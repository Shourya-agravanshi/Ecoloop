import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ADMIN_FLAGGED_BAGS,
  ADMIN_KIOSKS,
  WORKER_INITIAL_PICKUPS,
} from '../src/data/mockData.js';
import {
  INITIAL_CERTIFICATES,
  INITIAL_COMPLAINTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PAYOUTS,
  INITIAL_POINTS_CONFIG,
  INITIAL_POINTS_TRANSACTIONS,
  INITIAL_RECYCLING_BAGS,
  INITIAL_REDEMPTIONS,
  INITIAL_RESIDENTS,
  INITIAL_REWARDS,
  INITIAL_VERIFICATIONS,
  INITIAL_WORKERS,
} from '../src/data/seeds.js';
import { DEFAULT_SCORING_CONFIG } from '../src/utils/leaderboardScoring.js';
import {
  DEFAULT_SECURITY_CONFIG,
  enrichKioskSecurityDefaults,
} from '../src/utils/machineSecurity.js';
import { DEFAULT_REWARD_CONFIG } from '../src/utils/recyclingPerformance.js';
import type {
  AppNotification,
  CertificateRecord,
  Complaint,
  ComplaintUpdate,
  FlaggedBagRecord,
  KioskRecord,
  PayoutRecord,
  PickupTask,
  PointsRuleConfig,
  PointsTransactionRecord,
  RecyclingBagRecord,
  RecyclingRewardConfig,
  RecyclingVerificationRecord,
  RedeemableReward,
  ResidentProfile,
  RewardRedemption,
  ScoringConfig,
  SecurityAlertRecord,
  SecurityAuditLogEntry,
  SecurityMonitorConfig,
  UserRole,
  WalletTransactionRecord,
  WorkerProfile,
} from '../src/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.resolve(__dirname, '../data');
const LEGACY_JSON_FILE = path.join(DEFAULT_DATA_DIR, 'db.json');

export interface StoredUser {
  id: string;
  username: string;
  passwordHash: string;
  role: UserRole;
  name: string;
  email?: string;
  phone?: string;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface StoredSession {
  token: string;
  refreshToken: string;
  userId: string;
  role: UserRole;
  deviceInfo: string;
  expiresAt: string;
  refreshExpiresAt: string;
  createdAt: string;
  lastSeenAt: string;
  revokedAt?: string;
}

export interface StoredLoginAttempt {
  rateKey: string;
  attemptedAt: number;
}

export interface DatabaseState {
  revision: number;
  users: StoredUser[];
  sessions: StoredSession[];
  loginAttempts: StoredLoginAttempt[];
  residents: ResidentProfile[];
  workers: WorkerProfile[];
  payouts: PayoutRecord[];
  walletTransactions: WalletTransactionRecord[];
  complaints: Complaint[];
  pickups: PickupTask[];
  kiosks: KioskRecord[];
  flaggedBags: FlaggedBagRecord[];
  notifications: AppNotification[];
  pointsConfig: PointsRuleConfig[];
  verifications: RecyclingVerificationRecord[];
  certificates: CertificateRecord[];
  rewards: RedeemableReward[];
  redemptions: RewardRedemption[];
  recyclingBags: RecyclingBagRecord[];
  rewardConfig: RecyclingRewardConfig;
  unlockedMilestonesByResident: Record<string, number[]>;
  scoringConfig: ScoringConfig;
  pointsTransactions: PointsTransactionRecord[];
  securityAlerts: SecurityAlertRecord[];
  securityAuditLogs: SecurityAuditLogEntry[];
  securityConfig: SecurityMonitorConfig;
}

export interface StorageDriver {
  readonly mode: string;
  readonly location: string;
  runTransaction<T = any>(fn: (state: DatabaseState) => { result: any; mutate?: boolean; resetDemo?: boolean }): T;
  replaceState(nextState: DatabaseState): void;
  close(): void;
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  if (!stored.includes(':')) return plain === stored;
  const [salt, expected] = stored.split(':');
  const actual = crypto.scryptSync(plain, salt, 32).toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

export function buildSeedState(useLegacyJson = true): DatabaseState {
  const now = new Date().toISOString();
  let legacy: any = null;
  if (useLegacyJson) {
    try {
      if (fs.existsSync(LEGACY_JSON_FILE)) {
        legacy = JSON.parse(fs.readFileSync(LEGACY_JSON_FILE, 'utf-8'));
      }
    } catch {
      legacy = null;
    }
  }

  const demoPassHash = hashPassword('password');

  const rawResidents: ResidentProfile[] =
    legacy?.residents?.length ? legacy.residents : INITIAL_RESIDENTS;
  const rawWorkers: WorkerProfile[] =
    legacy?.workers?.length ? legacy.workers : INITIAL_WORKERS;

  const residents: ResidentProfile[] = rawResidents.map((r) => ({
    ...r,
    username: (r.username || r.id).trim().toLowerCase(),
    phone: r.phone || '+91 90000 00000',
    email: r.email || `${(r.username || r.id).trim().toLowerCase()}@resident.ecoloop.in`,
    address: r.address || 'Indiranagar, Bengaluru',
    ward: r.ward || 'Ward 14 (Indiranagar)',
    apartment: r.apartment || 'Unit 101',
    society: r.society || 'Green Glen Apartments',
    walletBalance: Math.max(0, Number(r.walletBalance ?? 0)),
    reservedBalance: Math.max(0, Number(r.reservedBalance ?? 0)),
    lifetimeEarnings: Math.max(0, Number(r.lifetimeEarnings ?? 0)),
    totalDeposits: r.totalDeposits ?? 0,
    cleanStreak: r.cleanStreak ?? 0,
    pointsWeekly: r.pointsWeekly ?? 0,
    pointsMonthly: r.pointsMonthly ?? 0,
    pointsAnnual: r.pointsAnnual ?? 0,
    pointsAllTime: r.pointsAllTime ?? 0,
    totalKgRecycled: r.totalKgRecycled ?? 0,
    badges: Array.isArray(r.badges) ? r.badges : [],
    privacyHideFlat: Boolean(r.privacyHideFlat),
    status: r.status || 'active',
    registeredDate: r.registeredDate || 'Today',
    version: r.version ?? 1,
    updatedAt: r.updatedAt || now,
  }));

  const workers: WorkerProfile[] = rawWorkers.map((w) => ({
    ...w,
    username: (w.username || w.id).trim().toLowerCase(),
    monthlyStipend: w.monthlyStipend ?? 6500,
    registeredDate: w.registeredDate || 'Today',
  }));

  const users: StoredUser[] = [
    {
      id: 'ADM-001',
      username: 'admin',
      passwordHash: demoPassHash,
      role: 'admin',
      name: 'Municipal Administrator',
      email: 'admin.east@ecoloop.gov.in',
      phone: '+91 80 2559 1000',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
    ...residents.map((r) => ({
      id: r.id,
      username: r.username,
      passwordHash: demoPassHash,
      role: 'resident' as UserRole,
      name: r.name,
      email: r.email,
      phone: r.phone,
      status: r.status === 'suspended' ? ('suspended' as const) : ('active' as const),
      createdAt: now,
      updatedAt: now,
    })),
    ...workers.map((w) => ({
      id: w.id,
      username: w.username,
      passwordHash: demoPassHash,
      role: 'worker' as UserRole,
      name: w.name,
      email: w.email,
      phone: w.phone,
      status: 'active' as const,
      createdAt: now,
      updatedAt: now,
    })),
  ];

  const payouts: PayoutRecord[] = (legacy?.payouts?.length ? legacy.payouts : INITIAL_PAYOUTS).map(
    (p: PayoutRecord) => ({
      ...p,
      status: p.status || 'completed',
      createdAt: p.createdAt || p.timestamp || now,
      updatedAt: p.updatedAt || p.timestamp || now,
      completedAt: p.status === 'completed' ? p.completedAt || p.timestamp || now : undefined,
    })
  );

  const walletTransactions: WalletTransactionRecord[] = [];
  for (const pay of payouts) {
    const resObj = residents.find((r) => r.id === pay.residentId);
    if (!resObj) continue;
    const ts = pay.timestamp || now;
    walletTransactions.push({
      id: `TXN-SEED-${pay.id}`,
      residentId: pay.residentId,
      type: 'withdrawal_complete',
      amount: pay.amount,
      previousBalance: Number((resObj.walletBalance + pay.amount).toFixed(2)),
      resultingBalance: resObj.walletBalance,
      status: pay.status || 'completed',
      referenceId: pay.id,
      paymentRef: pay.utr,
      actorId: pay.residentId,
      actorRole: 'resident',
      reason: `Settled UPI withdrawal to ${pay.upiId}`,
      createdAt: ts,
      updatedAt: ts,
    });
  }

  return {
    revision: 1,
    users,
    sessions: [],
    loginAttempts: [],
    residents,
    workers,
    payouts,
    walletTransactions,
    complaints: structuredClone(legacy?.complaints?.length ? legacy.complaints : INITIAL_COMPLAINTS),
    pickups: structuredClone(legacy?.pickups?.length ? legacy.pickups : WORKER_INITIAL_PICKUPS),
    kiosks: structuredClone(legacy?.kiosks?.length ? legacy.kiosks : ADMIN_KIOSKS).map(
      (k: KioskRecord) => enrichKioskSecurityDefaults(k, now)
    ),
    flaggedBags: structuredClone(legacy?.flaggedBags?.length ? legacy.flaggedBags : ADMIN_FLAGGED_BAGS),
    notifications: structuredClone(
      legacy?.notifications?.length ? legacy.notifications : INITIAL_NOTIFICATIONS
    ),
    pointsConfig: structuredClone(
      legacy?.pointsConfig?.length ? legacy.pointsConfig : INITIAL_POINTS_CONFIG
    ),
    verifications: structuredClone(
      legacy?.verifications?.length ? legacy.verifications : INITIAL_VERIFICATIONS
    ),
    certificates: structuredClone(
      legacy?.certificates?.length ? legacy.certificates : INITIAL_CERTIFICATES
    ),
    rewards: structuredClone(legacy?.rewards?.length ? legacy.rewards : INITIAL_REWARDS),
    redemptions: structuredClone(legacy?.redemptions?.length ? legacy.redemptions : INITIAL_REDEMPTIONS),
    recyclingBags: structuredClone(INITIAL_RECYCLING_BAGS),
    rewardConfig: structuredClone(DEFAULT_REWARD_CONFIG),
    unlockedMilestonesByResident: {
      'RES-1042': [3],
    },
    scoringConfig: structuredClone(DEFAULT_SCORING_CONFIG),
    pointsTransactions: structuredClone(INITIAL_POINTS_TRANSACTIONS),
    securityAlerts: [],
    securityAuditLogs: [],
    securityConfig: structuredClone(DEFAULT_SECURITY_CONFIG),
  };
}

function tryResolveSqliteModule(): { DatabaseSync: any } | null {
  try {
    if (typeof (process as any).getBuiltinModule === 'function') {
      const mod = (process as any).getBuiltinModule('node:sqlite');
      if (mod && typeof mod.DatabaseSync === 'function') {
        // Probe instantiation in case experimental flag is required
        const test = new mod.DatabaseSync(':memory:');
        test.close();
        return mod;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function resolveWritablePath(filename: string, explicitEnv?: string): { filePath: string; tmpFallback: boolean } {
  if (explicitEnv) {
    const dir = path.dirname(explicitEnv);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return { filePath: explicitEnv, tmpFallback: explicitEnv.startsWith('/tmp') };
  }
  try {
    if (!fs.existsSync(DEFAULT_DATA_DIR)) {
      fs.mkdirSync(DEFAULT_DATA_DIR, { recursive: true });
    }
    const probe = path.join(DEFAULT_DATA_DIR, `.probe_${process.pid}_${Date.now()}`);
    fs.writeFileSync(probe, '1');
    fs.unlinkSync(probe);
    return { filePath: path.join(DEFAULT_DATA_DIR, filename), tmpFallback: false };
  } catch {
    const tmpDir = '/tmp/ecoloop-data';
    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
    return { filePath: path.join(tmpDir, filename), tmpFallback: true };
  }
}

/**
 * ACID SQLite Storage Driver (active on Node 22.13+ / 24 / 26+ local & VM hosts)
 */
class SqliteStorageDriver implements StorageDriver {
  private db: any;
  public readonly mode: string;
  public readonly location: string;

  constructor(sqliteMod: { DatabaseSync: any }, customPath?: string) {
    const resolved = resolveWritablePath('ecoloop.db', customPath || process.env.ECOLOOP_DB_PATH);
    this.location = resolved.filePath;
    this.mode = resolved.tmpFallback ? 'sqlite-tmp-fallback' : 'sqlite-persistent';
    this.db = new sqliteMod.DatabaseSync(this.location);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedIfNeeded();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS kv_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS residents (
        id TEXT PRIMARY KEY,
        wallet_balance REAL NOT NULL DEFAULT 0 CHECK (wallet_balance >= 0),
        reserved_balance REAL NOT NULL DEFAULT 0 CHECK (reserved_balance >= 0),
        version INTEGER NOT NULL DEFAULT 1,
        json_data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS payouts (
        id TEXT PRIMARY KEY,
        resident_id TEXT NOT NULL,
        amount REAL NOT NULL CHECK (amount > 0),
        status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'approved', 'rejected', 'failed', 'completed')),
        idempotency_key TEXT UNIQUE,
        utr TEXT UNIQUE,
        json_data TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS wallet_transactions (
        id TEXT PRIMARY KEY,
        resident_id TEXT NOT NULL,
        type TEXT NOT NULL,
        amount REAL NOT NULL,
        previous_balance REAL NOT NULL,
        resulting_balance REAL NOT NULL CHECK (resulting_balance >= 0),
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL,
        json_data TEXT NOT NULL
      );
      CREATE TRIGGER IF NOT EXISTS prevent_wallet_tx_update
      BEFORE UPDATE ON wallet_transactions
      BEGIN
        SELECT RAISE(ABORT, 'wallet_transactions ledger rows are immutable');
      END;
      CREATE TRIGGER IF NOT EXISTS prevent_wallet_tx_delete
      BEFORE DELETE ON wallet_transactions
      BEGIN
        SELECT RAISE(ABORT, 'wallet_transactions ledger rows are immutable');
      END;
    `);
  }

  private seedIfNeeded(): void {
    const migrated = this.db.prepare(`SELECT version FROM schema_migrations WHERE version = 2`).get();
    if (migrated) return;
    const seed = buildSeedState(true);
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.writeStateInternal(seed, true);
      this.db
        .prepare(`INSERT OR REPLACE INTO schema_migrations (version, applied_at) VALUES (2, ?)`)
        .run(new Date().toISOString());
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  private readStateInternal(): DatabaseState {
    const kvRows = this.db.prepare(`SELECT key, value FROM kv_state`).all() as Array<{
      key: string;
      value: string;
    }>;
    const kv = new Map<string, any>();
    for (const r of kvRows) kv.set(r.key, JSON.parse(r.value));

    const residents = (this.db.prepare(`SELECT json_data FROM residents ORDER BY rowid ASC`).all() as any[]).map(
      (r) => JSON.parse(r.json_data) as ResidentProfile
    );
    const payouts = (this.db.prepare(`SELECT json_data FROM payouts ORDER BY rowid DESC`).all() as any[]).map(
      (r) => JSON.parse(r.json_data) as PayoutRecord
    );
    const walletTransactions = (
      this.db.prepare(`SELECT json_data FROM wallet_transactions ORDER BY created_at DESC`).all() as any[]
    ).map((r) => JSON.parse(r.json_data) as WalletTransactionRecord);

    return {
      revision: Number(kv.get('revision') ?? 1),
      users: kv.get('users') || [],
      sessions: kv.get('sessions') || [],
      loginAttempts: kv.get('loginAttempts') || [],
      residents,
      workers: kv.get('workers') || [],
      payouts,
      walletTransactions,
      complaints: kv.get('complaints') || [],
      pickups: kv.get('pickups') || [],
      kiosks: (kv.get('kiosks') || []).map((k: KioskRecord) =>
        enrichKioskSecurityDefaults(k, new Date().toISOString())
      ),
      flaggedBags: kv.get('flaggedBags') || [],
      notifications: kv.get('notifications') || [],
      pointsConfig: kv.get('pointsConfig') || [],
      verifications: kv.get('verifications') || [],
      certificates: kv.get('certificates') || [],
      rewards: kv.get('rewards') || [],
      redemptions: kv.get('redemptions') || [],
      recyclingBags: kv.get('recyclingBags') ?? structuredClone(INITIAL_RECYCLING_BAGS),
      rewardConfig: kv.get('rewardConfig') ?? structuredClone(DEFAULT_REWARD_CONFIG),
      unlockedMilestonesByResident: kv.get('unlockedMilestonesByResident') ?? { 'RES-1042': [3] },
      scoringConfig: kv.get('scoringConfig') ?? structuredClone(DEFAULT_SCORING_CONFIG),
      pointsTransactions:
        kv.get('pointsTransactions') ?? structuredClone(INITIAL_POINTS_TRANSACTIONS),
      securityAlerts: kv.get('securityAlerts') ?? [],
      securityAuditLogs: kv.get('securityAuditLogs') ?? [],
      securityConfig: kv.get('securityConfig') ?? structuredClone(DEFAULT_SECURITY_CONFIG),
    };
  }

  private writeStateInternal(state: DatabaseState, allowLedgerReset = false): void {
    const upsertKv = this.db.prepare(
      `INSERT INTO kv_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    );

    const kvKeys: Array<keyof DatabaseState> = [
      'revision',
      'users',
      'sessions',
      'loginAttempts',
      'workers',
      'complaints',
      'pickups',
      'kiosks',
      'flaggedBags',
      'notifications',
      'pointsConfig',
      'verifications',
      'certificates',
      'rewards',
      'redemptions',
      'recyclingBags',
      'rewardConfig',
      'unlockedMilestonesByResident',
      'scoringConfig',
      'pointsTransactions',
      'securityAlerts',
      'securityAuditLogs',
      'securityConfig',
    ];
    for (const k of kvKeys) {
      upsertKv.run(k, JSON.stringify(state[k]));
    }

    // Upsert residents (never silently lose check constraints)
    const upsertRes = this.db.prepare(`
      INSERT INTO residents (id, wallet_balance, reserved_balance, version, json_data)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        wallet_balance = excluded.wallet_balance,
        reserved_balance = excluded.reserved_balance,
        version = excluded.version,
        json_data = excluded.json_data
    `);
    for (const r of state.residents) {
      upsertRes.run(
        r.id,
        Number(r.walletBalance ?? 0),
        Number(r.reservedBalance ?? 0),
        r.version ?? 1,
        JSON.stringify(r)
      );
    }

    // Upsert payouts
    const upsertPay = this.db.prepare(`
      INSERT INTO payouts (id, resident_id, amount, status, idempotency_key, utr, json_data)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status = excluded.status,
        utr = excluded.utr,
        json_data = excluded.json_data
    `);
    for (const p of state.payouts) {
      upsertPay.run(
        p.id,
        p.residentId,
        p.amount,
        p.status,
        p.idempotencyKey || null,
        p.utr || null,
        JSON.stringify(p)
      );
    }

    if (allowLedgerReset) {
      this.db.exec(`
        DROP TRIGGER IF EXISTS prevent_wallet_tx_delete;
        DELETE FROM wallet_transactions;
        CREATE TRIGGER prevent_wallet_tx_delete
        BEFORE DELETE ON wallet_transactions
        BEGIN
          SELECT RAISE(ABORT, 'wallet_transactions ledger rows are immutable');
        END;
      `);
      this.db.exec(`DELETE FROM payouts; DELETE FROM residents;`);
      for (const r of state.residents) {
        upsertRes.run(r.id, Number(r.walletBalance ?? 0), Number(r.reservedBalance ?? 0), r.version ?? 1, JSON.stringify(r));
      }
      for (const p of state.payouts) {
        upsertPay.run(p.id, p.residentId, p.amount, p.status, p.idempotencyKey || null, p.utr || null, JSON.stringify(p));
      }
    }

    // Append-only wallet_transactions (INSERT OR IGNORE only - existing rows stay untouched!)
    const insertTx = this.db.prepare(`
      INSERT OR IGNORE INTO wallet_transactions (
        id, resident_id, type, amount, previous_balance, resulting_balance, idempotency_key, created_at, json_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const tx of state.walletTransactions) {
      insertTx.run(
        tx.id,
        tx.residentId,
        tx.type,
        tx.amount,
        tx.previousBalance,
        tx.resultingBalance,
        tx.idempotencyKey || null,
        tx.createdAt,
        JSON.stringify(tx)
      );
    }
  }

  public runTransaction<T = any>(
    fn: (state: DatabaseState) => { result: any; mutate?: boolean; resetDemo?: boolean }
  ): T {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const state = this.readStateInternal();
      const outcome = fn(state);
      if (outcome.resetDemo) {
        const fresh = buildSeedState(false);
        this.writeStateInternal(fresh, true);
      } else if (outcome.mutate) {
        this.writeStateInternal(state, false);
      }
      this.db.exec('COMMIT;');
      return outcome.result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback failure
      }
      throw err;
    }
  }

  public replaceState(nextState: DatabaseState): void {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.writeStateInternal(nextState, true);
      this.db.exec('COMMIT;');
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback failure
      }
      throw err;
    }
  }

  public close(): void {
    this.db.close();
  }
}

/**
 * Node 18/20 & Serverless-compatible Transactional JSON Driver (fallback when node:sqlite is absent)
 */
class JsonTransactionalDriver implements StorageDriver {
  private state: DatabaseState;
  public readonly mode: string;
  public readonly location: string;

  constructor(customPath?: string) {
    const resolved = resolveWritablePath('ecoloop-state.json', customPath || process.env.ECOLOOP_STATE_PATH);
    this.location = resolved.filePath;
    this.mode = resolved.tmpFallback ? 'json-serverless-tmp' : 'json-persistent';
    this.state = this.load();
  }

  private load(): DatabaseState {
    try {
      if (fs.existsSync(this.location)) {
        const parsed = JSON.parse(fs.readFileSync(this.location, 'utf-8'));
        if (parsed && Array.isArray(parsed.residents) && Array.isArray(parsed.users)) {
          return {
            ...parsed,
            recyclingBags: parsed.recyclingBags ?? structuredClone(INITIAL_RECYCLING_BAGS),
            rewardConfig: parsed.rewardConfig ?? structuredClone(DEFAULT_REWARD_CONFIG),
            unlockedMilestonesByResident: parsed.unlockedMilestonesByResident ?? { 'RES-1042': [3] },
            scoringConfig: parsed.scoringConfig ?? structuredClone(DEFAULT_SCORING_CONFIG),
            kiosks: (parsed.kiosks || []).map((k: KioskRecord) =>
              enrichKioskSecurityDefaults(k, new Date().toISOString())
            ),
            pointsTransactions:
              parsed.pointsTransactions ?? structuredClone(INITIAL_POINTS_TRANSACTIONS),
            securityAlerts: parsed.securityAlerts ?? [],
            securityAuditLogs: parsed.securityAuditLogs ?? [],
            securityConfig: parsed.securityConfig ?? structuredClone(DEFAULT_SECURITY_CONFIG),
          } as DatabaseState;
        }
      }
    } catch {
      // ignore corrupted temp snapshot
    }
    const seeded = buildSeedState(true);
    this.persist(seeded);
    return seeded;
  }

  private persist(nextState: DatabaseState): void {
    try {
      const tmp = `${this.location}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(nextState), 'utf-8');
      fs.renameSync(tmp, this.location);
    } catch {
      // gracefully ignore read-only disk environments
    }
  }

  public runTransaction<T = any>(
    fn: (state: DatabaseState) => { result: any; mutate?: boolean; resetDemo?: boolean }
  ): T {
    const workingCopy = structuredClone(this.state);
    const prevTxIds = new Set(this.state.walletTransactions.map((t) => t.id));
    const outcome = fn(workingCopy);

    if (outcome.resetDemo) {
      this.state = buildSeedState(false);
      this.persist(this.state);
      return outcome.result;
    }

    if (outcome.mutate) {
      // Enforce SQLite-equivalent invariants
      for (const r of workingCopy.residents) {
        if (r.walletBalance < 0 || (r.reservedBalance ?? 0) < 0) {
          throw new Error('Balance invariant violation: negative wallet balance disallowed.');
        }
      }
      const seenKeys = new Set<string>();
      for (const p of workingCopy.payouts) {
        if (p.idempotencyKey) {
          if (seenKeys.has(p.idempotencyKey)) throw new Error('Duplicate idempotencyKey disallowed.');
          seenKeys.add(p.idempotencyKey);
        }
      }
      // Enforce immutable wallet_transactions
      const nextTxIds = new Set(workingCopy.walletTransactions.map((t) => t.id));
      for (const id of prevTxIds) {
        if (!nextTxIds.has(id)) throw new Error('wallet_transactions ledger rows are immutable.');
      }

      this.state = workingCopy;
      this.persist(this.state);
    }
    return outcome.result;
  }

  public replaceState(nextState: DatabaseState): void {
    this.state = structuredClone(nextState);
    this.persist(this.state);
  }

  public close(): void {
    // nothing to close
  }
}

export function createStorageDriver(customPath?: string): StorageDriver {
  const sqliteMod = tryResolveSqliteModule();
  if (sqliteMod) {
    try {
      return new SqliteStorageDriver(sqliteMod, customPath);
    } catch (err) {
      console.warn('[EcoLoop DB] SQLite initialization failed, falling back to JSON ACID driver:', err);
    }
  }
  return new JsonTransactionalDriver(customPath);
}
