import type { Firestore } from 'firebase-admin/firestore';
import {
  DEFAULT_SCORING_CONFIG,
} from '../src/utils/leaderboardScoring.js';
import {
  DEFAULT_SECURITY_CONFIG,
  enrichKioskSecurityDefaults,
} from '../src/utils/machineSecurity.js';
import { DEFAULT_REWARD_CONFIG } from '../src/utils/recyclingPerformance.js';
import type { DatabaseState } from './storage.js';

export interface FirestoreLikeDocSnap {
  exists: boolean;
  id: string;
  data(): Record<string, any> | undefined;
}

export interface FirestoreLikeCollection {
  doc(id: string): {
    get(): Promise<FirestoreLikeDocSnap>;
    set(data: Record<string, any>): Promise<unknown>;
    delete(): Promise<unknown>;
  };
  get(): Promise<{ docs: Array<{ id: string; data(): Record<string, any> }> }>;
}

export interface FirestoreLikeBatch {
  set(docRef: any, data: Record<string, any>): void;
  delete(docRef: any): void;
  commit(): Promise<unknown>;
}

export interface FirestoreLike {
  collection(path: string): FirestoreLikeCollection;
  batch(): FirestoreLikeBatch;
  runTransaction<T>(
    fn: (tx: {
      get(ref: any): Promise<FirestoreLikeDocSnap>;
      set(ref: any, data: Record<string, any>): void;
    }) => Promise<T>
  ): Promise<T>;
}

interface PendingOp {
  type: 'set' | 'delete';
  collection: string;
  id: string;
  data?: Record<string, any>;
}

const ARRAY_COLLECTION_SPECS: Array<{
  stateKey: keyof DatabaseState;
  collection: string;
  getId: (item: any, idx: number) => string;
  appendOnly?: boolean;
  ephemeral?: boolean;
}> = [
  { stateKey: 'users', collection: 'users', getId: (u) => String(u.id) },
  { stateKey: 'residents', collection: 'residents', getId: (r) => String(r.id) },
  { stateKey: 'workers', collection: 'workers', getId: (w) => String(w.id) },
  { stateKey: 'payouts', collection: 'payouts', getId: (p) => String(p.id) },
  {
    stateKey: 'walletTransactions',
    collection: 'walletTransactions',
    getId: (t) => String(t.id),
    appendOnly: true,
  },
  { stateKey: 'complaints', collection: 'complaints', getId: (c) => String(c.id) },
  { stateKey: 'pickups', collection: 'pickups', getId: (p) => String(p.id) },
  { stateKey: 'kiosks', collection: 'kiosks', getId: (k) => String(k.id) },
  { stateKey: 'flaggedBags', collection: 'flaggedBags', getId: (f) => String(f.id) },
  { stateKey: 'notifications', collection: 'notifications', getId: (n) => String(n.id) },
  { stateKey: 'pointsConfig', collection: 'pointsConfig', getId: (p) => String(p.activity) },
  { stateKey: 'verifications', collection: 'verifications', getId: (v) => String(v.id) },
  { stateKey: 'certificates', collection: 'certificates', getId: (c) => String(c.id) },
  { stateKey: 'rewards', collection: 'rewards', getId: (r) => String(r.id) },
  { stateKey: 'redemptions', collection: 'redemptions', getId: (r) => String(r.id) },
  { stateKey: 'recyclingBags', collection: 'recyclingBags', getId: (b) => String(b.id) },
  {
    stateKey: 'pointsTransactions',
    collection: 'pointsTransactions',
    getId: (pt) => String(pt.id),
    appendOnly: true,
  },
  { stateKey: 'securityAlerts', collection: 'securityAlerts', getId: (sa) => String(sa.id) },
  {
    stateKey: 'securityAuditLogs',
    collection: 'securityAuditLogs',
    getId: (sal) => String(sal.id),
    appendOnly: true,
  },
  {
    stateKey: 'sessions',
    collection: 'sessions',
    getId: (s) => encodeURIComponent(String(s.token)).slice(0, 120),
    ephemeral: true,
  },
  {
    stateKey: 'loginAttempts',
    collection: 'loginAttempts',
    getId: (a, idx) =>
      `${String(a.rateKey || 'global').replace(/[^a-zA-Z0-9_-]/g, '_')}_${a.attemptedAt}_${idx}`,
    ephemeral: true,
  },
];

function stripUndefined<T>(val: T): T {
  if (val === undefined) return undefined as T;
  return JSON.parse(JSON.stringify(val));
}

export class FirestoreRepository {
  private db: FirestoreLike;
  private seededChecked = false;

  constructor(db: Firestore | FirestoreLike) {
    this.db = db as unknown as FirestoreLike;
  }

  public async getRemoteRevision(): Promise<number | null> {
    const snap = await this.db.collection('config').doc('system_meta').get();
    if (!snap.exists) return null;
    const d = snap.data();
    return d && typeof d.revision === 'number' ? d.revision : 1;
  }

  public async ensureSeeded(buildSeedFn: () => DatabaseState): Promise<boolean> {
    if (this.seededChecked) return false;
    const snap = await this.db.collection('config').doc('system_meta').get();
    this.seededChecked = true;
    if (snap.exists) {
      return false;
    }

    const seed = buildSeedFn();
    await this.writeFullState(seed);
    return true;
  }

  public async loadFullState(): Promise<DatabaseState | null> {
    const metaSnap = await this.db.collection('config').doc('system_meta').get();
    if (!metaSnap.exists) return null;
    const metaData = metaSnap.data() || {};

    const [
      rewardDoc,
      scoringDoc,
      securityDoc,
      milestonesDoc,
      ...collectionSnaps
    ] = await Promise.all([
      this.db.collection('config').doc('reward').get(),
      this.db.collection('config').doc('scoring').get(),
      this.db.collection('config').doc('security').get(),
      this.db.collection('config').doc('milestones').get(),
      ...ARRAY_COLLECTION_SPECS.map((spec) => this.db.collection(spec.collection).get()),
    ]);

    const state: Record<string, any> = {
      revision: Number(metaData.revision || 1),
      rewardConfig: rewardDoc.exists ? rewardDoc.data() : structuredClone(DEFAULT_REWARD_CONFIG),
      scoringConfig: scoringDoc.exists ? scoringDoc.data() : structuredClone(DEFAULT_SCORING_CONFIG),
      securityConfig: securityDoc.exists
        ? securityDoc.data()
        : structuredClone(DEFAULT_SECURITY_CONFIG),
      unlockedMilestonesByResident: milestonesDoc.exists
        ? (milestonesDoc.data()?.byResident || {})
        : {},
    };

    const now = new Date().toISOString();
    ARRAY_COLLECTION_SPECS.forEach((spec, idx) => {
      const snap = collectionSnaps[idx];
      let items = snap.docs.map((d) => d.data());
      if (spec.stateKey === 'kiosks') {
        items = items.map((k: any) => enrichKioskSecurityDefaults(k, now));
      } else if (spec.stateKey === 'recyclingBags') {
        items.sort((a: any, b: any) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
      } else if (spec.stateKey === 'payouts') {
        items.sort((a: any, b: any) => String(b.requestedAt || '').localeCompare(String(a.requestedAt || '')));
      } else if (
        spec.stateKey === 'walletTransactions' ||
        spec.stateKey === 'pointsTransactions' ||
        spec.stateKey === 'securityAuditLogs' ||
        spec.stateKey === 'complaints' ||
        spec.stateKey === 'verifications' ||
        spec.stateKey === 'redemptions'
      ) {
        items.sort((a: any, b: any) => String(b.createdAt || b.timestamp || '').localeCompare(String(a.createdAt || a.timestamp || '')));
      } else if (spec.stateKey === 'notifications') {
        items.sort((a: any, b: any) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
      } else if (spec.stateKey === 'securityAlerts') {
        items.sort((a: any, b: any) => String(b.detectedAt || '').localeCompare(String(a.detectedAt || '')));
      }
      state[spec.stateKey] = items;
    });

    return state as DatabaseState;
  }

  public async writeFullState(state: DatabaseState): Promise<void> {
    const ops: PendingOp[] = [];

    for (const spec of ARRAY_COLLECTION_SPECS) {
      const arr = (state[spec.stateKey] as any[]) || [];
      arr.forEach((item, idx) => {
        const docId = spec.getId(item, idx);
        ops.push({
          type: 'set',
          collection: spec.collection,
          id: docId,
          data: stripUndefined(item),
        });
      });
    }

    ops.push(
      {
        type: 'set',
        collection: 'config',
        id: 'reward',
        data: stripUndefined(state.rewardConfig),
      },
      {
        type: 'set',
        collection: 'config',
        id: 'scoring',
        data: stripUndefined(state.scoringConfig),
      },
      {
        type: 'set',
        collection: 'config',
        id: 'security',
        data: stripUndefined(state.securityConfig),
      },
      {
        type: 'set',
        collection: 'config',
        id: 'milestones',
        data: stripUndefined({ byResident: state.unlockedMilestonesByResident || {} }),
      }
    );

    await this.commitOpsChunked(ops);

    const metaRef = this.db.collection('config').doc('system_meta');
    await this.db.runTransaction(async (tx) => {
      await tx.get(metaRef);
      tx.set(metaRef, {
        revision: Number(state.revision || 1),
        updatedAt: new Date().toISOString(),
      });
    });
  }

  public async syncDiff(
    prevState: DatabaseState,
    nextState: DatabaseState,
    isReset = false
  ): Promise<void> {
    if (isReset) {
      await this.resetToState(nextState);
      return;
    }

    const ops: PendingOp[] = [];

    for (const spec of ARRAY_COLLECTION_SPECS) {
      const prevArr = (prevState[spec.stateKey] as any[]) || [];
      const nextArr = (nextState[spec.stateKey] as any[]) || [];

      const prevMap = new Map<string, string>();
      prevArr.forEach((item, idx) => {
        prevMap.set(spec.getId(item, idx), JSON.stringify(stripUndefined(item)));
      });

      const nextMap = new Map<string, any>();
      nextArr.forEach((item, idx) => {
        const id = spec.getId(item, idx);
        const clean = stripUndefined(item);
        const json = JSON.stringify(clean);
        nextMap.set(id, clean);

        if (prevMap.get(id) !== json) {
          ops.push({ type: 'set', collection: spec.collection, id, data: clean });
        }
      });

      // Only delete removed documents for mutable collections (never delete append-only ledgers)
      if (!spec.appendOnly) {
        for (const oldId of prevMap.keys()) {
          if (!nextMap.has(oldId)) {
            ops.push({ type: 'delete', collection: spec.collection, id: oldId });
          }
        }
      }
    }

    const configDocs: Array<{ id: string; prev: any; next: any }> = [
      { id: 'reward', prev: prevState.rewardConfig, next: nextState.rewardConfig },
      { id: 'scoring', prev: prevState.scoringConfig, next: nextState.scoringConfig },
      { id: 'security', prev: prevState.securityConfig, next: nextState.securityConfig },
      {
        id: 'milestones',
        prev: { byResident: prevState.unlockedMilestonesByResident || {} },
        next: { byResident: nextState.unlockedMilestonesByResident || {} },
      },
    ];

    for (const c of configDocs) {
      const pClean = stripUndefined(c.prev);
      const nClean = stripUndefined(c.next);
      if (JSON.stringify(pClean) !== JSON.stringify(nClean)) {
        ops.push({ type: 'set', collection: 'config', id: c.id, data: nClean });
      }
    }

    if (ops.length > 0) {
      await this.commitOpsChunked(ops);
    }

    if (prevState.revision !== nextState.revision) {
      const metaRef = this.db.collection('config').doc('system_meta');
      await this.db.runTransaction(async (tx) => {
        const current = await tx.get(metaRef);
        const currentRev = current.exists ? Number(current.data()?.revision || 0) : 0;
        tx.set(metaRef, {
          revision: Math.max(currentRev, Number(nextState.revision || 1)),
          updatedAt: new Date().toISOString(),
        });
      });
    }
  }

  public async resetToState(freshState: DatabaseState): Promise<void> {
    const ops: PendingOp[] = [];
    const existingSnaps = await Promise.all(
      ARRAY_COLLECTION_SPECS.map((spec) => this.db.collection(spec.collection).get())
    );
    ARRAY_COLLECTION_SPECS.forEach((spec, idx) => {
      for (const doc of existingSnaps[idx].docs) {
        ops.push({ type: 'delete', collection: spec.collection, id: doc.id });
      }
    });
    if (ops.length > 0) {
      await this.commitOpsChunked(ops);
    }
    await this.writeFullState(freshState);
  }

  private async commitOpsChunked(ops: PendingOp[]): Promise<void> {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const chunk = ops.slice(i, i + CHUNK_SIZE);
      const batch = this.db.batch();
      for (const op of chunk) {
        const ref = this.db.collection(op.collection).doc(op.id);
        if (op.type === 'set') {
          batch.set(ref, op.data || {});
        } else {
          batch.delete(ref);
        }
      }
      await batch.commit();
    }
  }
}
