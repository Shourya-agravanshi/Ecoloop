import crypto from 'node:crypto';
import type {
  AppNotification,
  AuthUser,
  CertificateRecord,
  Complaint,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintUpdate,
  FlaggedBagRecord,
  KioskRecord,
  LeaderboardEntry,
  LeaderboardPeriod,
  MachineSecurityStatus,
  MachineSensorCapabilities,
  PayoutRecord,
  PeriodLeaderboards,
  PickupTask,
  PointsRuleConfig,
  PointsTransactionRecord,
  RecyclingActivityType,
  RecyclingBagRecord,
  RecyclingRewardConfig,
  RecyclingVerificationRecord,
  RedeemableReward,
  ResidentProfile,
  RewardRedemption,
  ScoringConfig,
  SecurityAlertRecord,
  SecurityAuditLogEntry,
  SecurityDetectionSource,
  SecurityMonitorConfig,
  SecuritySeverity,
  SecurityThreatCategory,
  UserRole,
  WalletTransactionRecord,
  WasteMaterialCategory,
  WithdrawalStatus,
  WorkerProfile,
} from '../src/types.js';
import {
  buildPointsTransactionsFromBags,
  calculateBagPointsBreakdown,
  computeAllPeriodLeaderboards,
  computeLeaderboardForPeriod,
} from '../src/utils/leaderboardScoring.js';
import {
  DEFAULT_SENSOR_CAPABILITIES,
  THREAT_CATALOG,
} from '../src/utils/machineSecurity.js';
import {
  calculateBagPurity,
  calculateBagReward,
  classifyPurity,
  computeResidentPerformance,
} from '../src/utils/recyclingPerformance.js';
import { eventHub } from './events.js';
import {
  getAdminFirestore,
  isFirebaseAdminConfigured,
  provisionFirebaseAuthUser,
} from './firebaseAdmin.js';
import { FirestoreRepository } from './firestoreRepository.js';
import {
  buildSeedState,
  createStorageDriver,
  hashPassword,
  verifyPassword,
  type DatabaseState,
  type StorageDriver,
} from './storage.js';

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_WINDOW_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface DatabaseSnapshot {
  revision: number;
  residents: ResidentProfile[];
  workers: WorkerProfile[];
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
  payouts: PayoutRecord[];
  walletTransactions: WalletTransactionRecord[];
  recyclingBags: RecyclingBagRecord[];
  rewardConfig: RecyclingRewardConfig;
  unlockedMilestonesByResident: Record<string, number[]>;
  scoringConfig: ScoringConfig;
  pointsTransactions: PointsTransactionRecord[];
  leaderboards: PeriodLeaderboards;
  securityAlerts: SecurityAlertRecord[];
  securityAuditLogs: SecurityAuditLogEntry[];
  securityConfig: SecurityMonitorConfig;
}

export interface SessionValidationResult {
  user: AuthUser;
  token: string;
  expiresAt: string;
}

const VPA_REGEX = /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z]{2,32}$/;

export class BackendDatabase {
  private driver: StorageDriver;
  private firestoreRepo: FirestoreRepository | null = null;
  private remoteSyncQueue: Promise<void> = Promise.resolve();
  private remoteHydratedOnce = false;
  private remoteInitInFlight: Promise<void> | null = null;
  public readonly dbFilePath: string;
  public readonly storageMode: string;

  constructor(customPath?: string, customFirestoreRepo?: FirestoreRepository) {
    this.driver = createStorageDriver(customPath);
    this.dbFilePath = this.driver.location;
    if (customFirestoreRepo) {
      this.firestoreRepo = customFirestoreRepo;
    } else if (!customPath && isFirebaseAdminConfigured()) {
      const afs = getAdminFirestore();
      if (afs) this.firestoreRepo = new FirestoreRepository(afs);
    }
    this.storageMode = this.firestoreRepo ? `firestore+${this.driver.mode}` : this.driver.mode;
  }

  public close(): void {
    this.driver.close();
  }

  public hasRemoteFirestore(): boolean {
    return this.firestoreRepo !== null;
  }

  public async flushRemote(): Promise<void> {
    await this.remoteSyncQueue;
  }

  private enqueueRemoteSync(task: () => Promise<void>): void {
    this.remoteSyncQueue = this.remoteSyncQueue
      .then(task)
      .catch((err) => {
        console.error('[EcoLoop Firestore] Remote sync error:', err);
      });
  }

  public async syncFromRemoteIfNeeded(): Promise<void> {
    if (!this.firestoreRepo) return;
    if (this.remoteInitInFlight) {
      await this.remoteInitInFlight;
      return;
    }

    this.remoteInitInFlight = (async () => {
      try {
        await this.remoteSyncQueue;
        const repo = this.firestoreRepo!;
        await repo.ensureSeeded(() => buildSeedState(true));
        const remoteRev = await repo.getRemoteRevision();
        const localRev = this.getRevision();

        if (!this.remoteHydratedOnce || (remoteRev !== null && remoteRev > localRev)) {
          const remoteState = await repo.loadFullState();
          if (remoteState) {
            this.driver.replaceState(remoteState);
          }
          this.remoteHydratedOnce = true;
        }
      } finally {
        this.remoteInitInFlight = null;
      }
    })();

    await this.remoteInitInFlight;
  }

  private runTransaction<T = any>(
    fn: (state: DatabaseState) => { result: any; mutate?: boolean; resetDemo?: boolean }
  ): T {
    let prevSnapshot: DatabaseState | null = null;
    let nextSnapshot: DatabaseState | null = null;
    let didMutate = false;
    let didReset = false;

    const result = this.driver.runTransaction<T>((state) => {
      if (this.firestoreRepo) {
        prevSnapshot = structuredClone(state);
      }
      const outcome = fn(state);
      if (this.firestoreRepo && (outcome.mutate || outcome.resetDemo)) {
        didMutate = Boolean(outcome.mutate);
        didReset = Boolean(outcome.resetDemo);
        if (!outcome.resetDemo) {
          nextSnapshot = structuredClone(state);
        }
      }
      return outcome;
    });

    if (this.firestoreRepo && (didMutate || didReset) && prevSnapshot) {
      const capturedPrev = prevSnapshot;
      const capturedNext = didReset
        ? this.driver.runTransaction((s) => ({ result: structuredClone(s) }))
        : nextSnapshot;
      if (capturedNext) {
        this.enqueueRemoteSync(() =>
          this.firestoreRepo!.syncDiff(capturedPrev, capturedNext, didReset)
        );
      }
    }

    return result;
  }

  public getRevision(): number {
    return this.runTransaction((s) => ({ result: s.revision }));
  }

  public resolveLoginEmail(identifier: string): {
    email: string;
    username: string;
    role: UserRole;
    id: string;
  } | null {
    const clean = identifier.trim().toLowerCase();
    const lookup = clean === 'resident' ? 'user' : clean;
    return this.runTransaction((state) => {
      const u = state.users.find(
        (row) =>
          row.username.toLowerCase() === lookup ||
          row.id.toLowerCase() === lookup ||
          (row.email && row.email.toLowerCase() === lookup)
      );
      if (!u) return { result: null };
      return {
        result: {
          id: u.id,
          username: u.username,
          role: u.role,
          email: u.email || `${u.username}@ecoloop.local`,
        },
      };
    });
  }

  public resolveAuthUserFromFirebase(params: {
    uid: string;
    email?: string;
    role?: string;
    ecoUserId?: string;
  }): AuthUser | null {
    const emailLower = params.email?.trim().toLowerCase();
    return this.runTransaction((state) => {
      const found = state.users.find(
        (u) =>
          (params.ecoUserId && u.id === params.ecoUserId) ||
          u.id === params.uid ||
          (emailLower && u.email?.toLowerCase() === emailLower)
      );
      if (!found || found.status !== 'active') return { result: null };
      const role = (params.role as UserRole) || found.role;
      return {
        result: {
          id: found.id,
          username: found.username,
          role,
          name: found.name,
          email: found.email,
          phone: found.phone,
          meta: { authProvider: 'firebase', firebaseUid: params.uid },
        },
      };
    });
  }

  // ==================== AUTHENTICATION & SESSIONS ====================

  private filterActiveAttempts(state: DatabaseState, rateKey: string): number[] {
    const cutoff = Date.now() - LOCKOUT_WINDOW_MS;
    state.loginAttempts = state.loginAttempts.filter((a) => a.attemptedAt >= cutoff);
    return state.loginAttempts
      .filter((a) => a.rateKey === rateKey)
      .map((a) => a.attemptedAt)
      .sort((a, b) => a - b);
  }

  public getRateLimitStatus(rateKey: string): {
    isLocked: boolean;
    attemptsLeft: number;
    remainingSeconds: number;
  } {
    return this.runTransaction((state) => {
      const timestamps = this.filterActiveAttempts(state, rateKey);
      if (timestamps.length >= MAX_LOGIN_ATTEMPTS) {
        const remainingSeconds = Math.max(
          0,
          Math.ceil((timestamps[0] + LOCKOUT_WINDOW_MS - Date.now()) / 1000)
        );
        if (remainingSeconds > 0) {
          return { result: { isLocked: true, attemptsLeft: 0, remainingSeconds } };
        }
      }
      return {
        result: {
          isLocked: false,
          attemptsLeft: Math.max(0, MAX_LOGIN_ATTEMPTS - timestamps.length),
          remainingSeconds: 0,
        },
      };
    });
  }

  public login(params: {
    username: string;
    password: string;
    expectedRole?: UserRole;
    deviceInfo?: string;
    rateKey?: string;
  }): {
    success: boolean;
    user?: AuthUser;
    token?: string;
    refreshToken?: string;
    expiresAt?: string;
    error?: string;
    isLocked?: boolean;
    attemptsLeft?: number;
    remainingSeconds?: number;
  } {
    const key = params.rateKey || 'global';
    let emittedAlert: SecurityAlertRecord | null = null;
    let emittedRevision = 0;

    const txResult = this.runTransaction((state) => {
      const activeAttempts = this.filterActiveAttempts(state, key);
      if (activeAttempts.length >= MAX_LOGIN_ATTEMPTS) {
        const remainingSeconds = Math.max(
          0,
          Math.ceil((activeAttempts[0] + LOCKOUT_WINDOW_MS - Date.now()) / 1000)
        );
        if (remainingSeconds > 0) {
          const m = Math.floor(remainingSeconds / 60);
          const s = remainingSeconds % 60;
          return {
            result: {
              success: false,
              isLocked: true,
              attemptsLeft: 0,
              remainingSeconds,
              error: `Too many failed login attempts (maximum 5 tries allowed in 10 minutes). Access is temporarily locked. Please try again in ${m > 0 ? `${m}m ${s}s` : `${s}s`}.`,
            },
          };
        }
      }

      const cleanUsername = params.username.trim().toLowerCase();
      const cleanPassword = params.password.trim();
      const lookup = cleanUsername === 'resident' ? 'user' : cleanUsername;

      const userRow = state.users.find(
        (u) => u.username.toLowerCase() === lookup || u.id.toLowerCase() === lookup
      );

      const failWithAttempt = (msgPrefix: string) => {
        state.loginAttempts.push({ rateKey: key, attemptedAt: Date.now() });
        const updated = this.filterActiveAttempts(state, key);
        const attemptsLeft = Math.max(0, MAX_LOGIN_ATTEMPTS - updated.length);
        const isLocked = updated.length >= MAX_LOGIN_ATTEMPTS;
        const remainingSeconds = isLocked
          ? Math.max(0, Math.ceil((updated[0] + LOCKOUT_WINDOW_MS - Date.now()) / 1000))
          : 0;

        const threshold = Math.max(2, state.securityConfig?.failedLoginThreshold || 3);
        if (updated.length >= threshold) {
          const existingOpen = state.securityAlerts.find(
            (a) =>
              a.threatType === 'failed_auth_burst' &&
              a.status !== 'resolved' &&
              !a.isSimulated &&
              a.evidenceLog.includes(`sourceKey=${key}`)
          );
          if (!existingOpen) {
            const targetMachine = state.kiosks[0];
            emittedAlert = this.appendSecurityAlertInTx(state, {
              machineId: targetMachine ? targetMachine.id : 'PORTAL-AUTH',
              threatType: 'failed_auth_burst',
              severity: isLocked ? 'critical' : 'warning',
              source: 'backend_security',
              description: `${updated.length} consecutive failed authentication attempts detected for username '${cleanUsername || 'unknown'}' from source '${key}'.`,
              evidenceLog: `endpoint=/api/auth/login | sourceKey=${key} | targetUser=${userRow?.id || cleanUsername || 'unknown'} | failedAttempts=${updated.length} | locked=${isLocked} | deviceInfo=${params.deviceInfo || 'unknown'}`,
            });
            state.revision += 1;
            emittedRevision = state.revision;
          } else {
            existingOpen.evidenceLog = `endpoint=/api/auth/login | sourceKey=${key} | latestUsername=${cleanUsername || 'unknown'} | failedAttempts=${updated.length} | locked=${isLocked}`;
            if (isLocked) existingOpen.severity = 'critical';
            existingOpen.description = `${updated.length} consecutive failed authentication attempts detected from source '${key}'.`;
          }
        }

        return {
          mutate: true,
          result: {
            success: false,
            isLocked,
            attemptsLeft,
            remainingSeconds,
            error: `${msgPrefix} ${
              isLocked
                ? 'Maximum 5 attempts reached. Locked for 10 minutes.'
                : `${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} remaining before temporary lockout.`
            }`,
          },
        };
      };

      if (!userRow) return failWithAttempt('Invalid username or password.');
      if (!verifyPassword(cleanPassword, userRow.passwordHash)) {
        return failWithAttempt('Incorrect password.');
      }
      if (params.expectedRole && userRow.role !== params.expectedRole) {
        return failWithAttempt(
          `Access Denied: Account '${cleanUsername}' is registered as a ${userRow.role}, not ${params.expectedRole}.`
        );
      }

      state.loginAttempts = state.loginAttempts.filter((a) => a.rateKey !== key);

      const now = Date.now();
      const createdAt = new Date(now).toISOString();
      const expiresAt = new Date(now + SESSION_TTL_MS).toISOString();
      const refreshExpiresAt = new Date(now + REFRESH_TTL_MS).toISOString();
      const token = `ecoloop_${userRow.role}_${crypto.randomUUID().replace(/-/g, '')}`;
      const refreshToken = `ecolref_${crypto.randomUUID().replace(/-/g, '')}`;

      state.sessions.push({
        token,
        refreshToken,
        userId: userRow.id,
        role: userRow.role,
        deviceInfo: params.deviceInfo || 'Web Browser',
        expiresAt,
        refreshExpiresAt,
        createdAt,
        lastSeenAt: createdAt,
      });

      const user: AuthUser = {
        id: userRow.id,
        username: userRow.username,
        role: userRow.role,
        name: userRow.name,
        email: userRow.email,
        phone: userRow.phone,
        token,
        meta: { loginTime: createdAt },
      };

      return {
        mutate: true,
        result: { success: true, user, token, refreshToken, expiresAt },
      };
    });

    if (emittedAlert) {
      this.emitSecurityAlertSse(emittedAlert, emittedRevision || this.getRevision(), 'security_alert_created');
    }
    return txResult;
  }

  public validateSession(token: string): SessionValidationResult | null {
    if (!token) return null;
    const now = new Date().toISOString();
    return this.runTransaction((state) => {
      const sess = state.sessions.find((s) => s.token === token);
      if (!sess || sess.revokedAt || sess.expiresAt <= now) return { result: null };
      const userRow = state.users.find((u) => u.id === sess.userId);
      if (!userRow || userRow.status !== 'active') return { result: null };

      sess.lastSeenAt = now;
      return {
        mutate: true,
        result: {
          token: sess.token,
          expiresAt: sess.expiresAt,
          user: {
            id: userRow.id,
            username: userRow.username,
            role: userRow.role,
            name: userRow.name,
            email: userRow.email,
            phone: userRow.phone,
            token: sess.token,
          },
        },
      };
    });
  }

  public refreshSession(refreshToken: string): {
    success: boolean;
    token?: string;
    refreshToken?: string;
    expiresAt?: string;
    user?: AuthUser;
    error?: string;
  } {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    return this.runTransaction((state) => {
      const sess = state.sessions.find((s) => s.refreshToken === refreshToken);
      if (!sess || sess.revokedAt || sess.refreshExpiresAt <= nowIso) {
        return { result: { success: false, error: 'Refresh token invalid or expired' } };
      }
      const userRow = state.users.find((u) => u.id === sess.userId);
      if (!userRow || userRow.status !== 'active') {
        return { result: { success: false, error: 'User account inactive' } };
      }

      sess.revokedAt = nowIso;
      const newToken = `ecoloop_${sess.role}_${crypto.randomUUID().replace(/-/g, '')}`;
      const newRefresh = `ecolref_${crypto.randomUUID().replace(/-/g, '')}`;
      const newExpires = new Date(nowMs + SESSION_TTL_MS).toISOString();
      const newRefreshExpires = new Date(nowMs + REFRESH_TTL_MS).toISOString();

      state.sessions.push({
        token: newToken,
        refreshToken: newRefresh,
        userId: userRow.id,
        role: userRow.role,
        deviceInfo: sess.deviceInfo,
        expiresAt: newExpires,
        refreshExpiresAt: newRefreshExpires,
        createdAt: nowIso,
        lastSeenAt: nowIso,
      });

      return {
        mutate: true,
        result: {
          success: true,
          token: newToken,
          refreshToken: newRefresh,
          expiresAt: newExpires,
          user: {
            id: userRow.id,
            username: userRow.username,
            role: userRow.role,
            name: userRow.name,
            email: userRow.email,
            phone: userRow.phone,
            token: newToken,
          },
        },
      };
    });
  }

  public logoutSession(token: string): boolean {
    const now = new Date().toISOString();
    return this.runTransaction((state) => {
      const sess = state.sessions.find((s) => s.token === token && !s.revokedAt);
      if (!sess) return { result: false };
      sess.revokedAt = now;
      return { mutate: true, result: true };
    });
  }

  public getUserSessions(userId: string) {
    const now = new Date().toISOString();
    return this.runTransaction((state) => {
      const sessions = state.sessions
        .filter((s) => s.userId === userId && !s.revokedAt && s.expiresAt > now)
        .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt))
        .map((s) => ({
          deviceInfo: s.deviceInfo,
          createdAt: s.createdAt,
          lastSeenAt: s.lastSeenAt,
          expiresAt: s.expiresAt,
        }));
      return { result: sessions };
    });
  }

  // ==================== SCOPED BOOTSTRAP ====================

  private sanitizeResidentPublic(r: ResidentProfile): ResidentProfile {
    return {
      ...r,
      username: '',
      phone: '',
      email: '',
      address: r.ward,
      apartment: r.privacyHideFlat ? 'Flat Protected' : r.apartment,
      walletBalance: 0,
      reservedBalance: 0,
      lifetimeEarnings: 0,
    };
  }

  public getBootstrapForUser(user: AuthUser): DatabaseSnapshot {
    return this.runTransaction((state) => {
      if (user.role === 'admin') {
        return {
          result: {
            revision: state.revision,
            residents: structuredClone(state.residents),
            workers: structuredClone(state.workers),
            complaints: structuredClone(state.complaints),
            pickups: structuredClone(state.pickups),
            kiosks: structuredClone(state.kiosks),
            flaggedBags: structuredClone(state.flaggedBags),
            notifications: state.notifications.filter((n) => n.recipientRole === 'admin'),
            pointsConfig: structuredClone(state.pointsConfig),
            verifications: structuredClone(state.verifications),
            certificates: structuredClone(state.certificates),
            rewards: structuredClone(state.rewards),
            redemptions: structuredClone(state.redemptions),
            payouts: structuredClone(state.payouts),
            walletTransactions: structuredClone(state.walletTransactions),
            recyclingBags: structuredClone(state.recyclingBags),
            rewardConfig: structuredClone(state.rewardConfig),
            unlockedMilestonesByResident: structuredClone(state.unlockedMilestonesByResident),
            scoringConfig: structuredClone(state.scoringConfig),
            pointsTransactions: structuredClone(state.pointsTransactions),
            leaderboards: computeAllPeriodLeaderboards({
              residents: state.residents,
              bags: state.recyclingBags,
              pointsTransactions: state.pointsTransactions,
              config: state.scoringConfig,
              maskPrivateFlats: false,
            }),
            securityAlerts: structuredClone(state.securityAlerts),
            securityAuditLogs: structuredClone(state.securityAuditLogs),
            securityConfig: structuredClone(state.securityConfig),
          },
        };
      }

      if (user.role === 'worker') {
        // Workers view bags without resident wallet/earnings PII
        const workerScopedBags = state.recyclingBags.map((b) => ({
          ...b,
          rewardBreakdown: undefined,
          rewardCreditedAmount: undefined,
        }));
        return {
          result: {
            revision: state.revision,
            residents: [],
            workers: state.workers.filter((w) => w.id === user.id),
            complaints: state.complaints.filter((c) => c.assignedWorkerId === user.id),
            pickups: structuredClone(state.pickups),
            kiosks: structuredClone(state.kiosks),
            flaggedBags: [],
            notifications: state.notifications.filter(
              (n) => n.recipientRole === 'worker' && (!n.recipientId || n.recipientId === user.id)
            ),
            pointsConfig: structuredClone(state.pointsConfig),
            verifications: [],
            certificates: [],
            rewards: [],
            redemptions: [],
            payouts: [],
            walletTransactions: [],
            recyclingBags: workerScopedBags,
            rewardConfig: structuredClone(state.rewardConfig),
            unlockedMilestonesByResident: {},
            scoringConfig: structuredClone(state.scoringConfig),
            pointsTransactions: [],
            leaderboards: { weekly: [], monthly: [], annual: [], all_time: [] },
            securityAlerts: [],
            securityAuditLogs: [],
            securityConfig: structuredClone(state.securityConfig),
          },
        };
      }

      return {
        result: {
          revision: state.revision,
          residents: state.residents.map((r) =>
            r.id === user.id ? structuredClone(r) : this.sanitizeResidentPublic(r)
          ),
          workers: [],
          complaints: state.complaints.filter((c) => c.residentId === user.id),
          pickups: [],
          kiosks: structuredClone(state.kiosks),
          flaggedBags: [],
          notifications: state.notifications.filter(
            (n) => n.recipientRole === 'resident' && (!n.recipientId || n.recipientId === user.id)
          ),
          pointsConfig: structuredClone(state.pointsConfig),
          verifications: state.verifications.filter((v) => v.residentId === user.id),
          certificates: state.certificates.filter((c) => c.recipientId === user.id),
          rewards: structuredClone(state.rewards),
          redemptions: state.redemptions.filter((r) => r.residentId === user.id),
          payouts: state.payouts.filter((p) => p.residentId === user.id),
          walletTransactions: state.walletTransactions.filter((t) => t.residentId === user.id),
          recyclingBags: state.recyclingBags.filter((b) => b.residentId === user.id),
          rewardConfig: structuredClone(state.rewardConfig),
          unlockedMilestonesByResident: {
            [user.id]: structuredClone(state.unlockedMilestonesByResident[user.id] || []),
          },
          scoringConfig: structuredClone(state.scoringConfig),
          pointsTransactions: state.pointsTransactions.filter((t) => t.residentId === user.id),
          leaderboards: computeAllPeriodLeaderboards({
            residents: state.residents,
            bags: state.recyclingBags,
            pointsTransactions: state.pointsTransactions,
            config: state.scoringConfig,
            currentResidentId: user.id,
            maskPrivateFlats: true,
          }),
          securityAlerts: [],
          securityAuditLogs: [],
          securityConfig: structuredClone(state.securityConfig),
        },
      };
    });
  }

  // ==================== RESIDENTS ====================

  public getResidents(): ResidentProfile[] {
    return this.runTransaction((s) => ({ result: structuredClone(s.residents) }));
  }

  public getResidentById(id: string): ResidentProfile | undefined {
    return this.runTransaction((s) => {
      const match = s.residents.find((r) => r.id === id);
      return { result: match ? structuredClone(match) : undefined };
    });
  }

  public addResident(data: Partial<ResidentProfile>): ResidentProfile {
    const now = new Date().toISOString();
    const { resident, revision } = this.runTransaction((state) => {
      const nextNum = 1040 + state.residents.length + 1;
      const newId = data.id || `RES-${nextNum}`;
      const cleanName = (data.name || 'New Resident').trim();
      const baseUser = (
        data.username ||
        cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') ||
        newId.toLowerCase()
      )
        .trim()
        .toLowerCase();

      if (state.users.some((u) => u.username.toLowerCase() === baseUser || u.id === newId)) {
        throw new Error('UNIQUE constraint failed: username or id already exists');
      }

      const newRes: ResidentProfile = {
        id: newId,
        name: cleanName,
        username: baseUser,
        phone: data.phone || '+91 90000 00000',
        email: data.email || `${baseUser}@resident.ecoloop.in`,
        address: data.address || 'Flat 101, Green Glen Apartments',
        ward: data.ward || 'Ward 14 (Indiranagar)',
        apartment: data.apartment || 'Apt 101',
        society: data.society || data.ward || 'Green Glen Apartments',
        avatarUrl:
          data.avatarUrl ||
          'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        totalDeposits: 0,
        cleanStreak: 0,
        walletBalance: 0,
        reservedBalance: 0,
        lifetimeEarnings: 0,
        status: 'active',
        registeredDate: new Date().toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        pointsWeekly: 0,
        pointsMonthly: 0,
        pointsAnnual: 0,
        pointsAllTime: 0,
        totalKgRecycled: 0,
        badges: ['New Recycler'],
        privacyHideFlat: Boolean(data.privacyHideFlat),
        version: 1,
        updatedAt: now,
      };

      state.residents.push(newRes);
      state.users.push({
        id: newRes.id,
        username: newRes.username,
        passwordHash: hashPassword('password'),
        role: 'resident',
        name: newRes.name,
        email: newRes.email,
        phone: newRes.phone,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      });
      state.revision += 1;
      return { mutate: true, result: { resident: structuredClone(newRes), revision: state.revision } };
    });

    eventHub.emitScopedEvent({
      eventType: 'profile_updated',
      revision,
      ownerUserId: resident.id,
      publicLeaderboardRefresh: true,
      recordId: resident.id,
      summary: `New resident enrolled: ${resident.name}`,
    });

    if (this.firestoreRepo && resident.email) {
      void provisionFirebaseAuthUser({
        uid: resident.id,
        email: resident.email,
        displayName: resident.name,
        role: 'resident',
        ecoUserId: resident.id,
      });
    }

    return resident;
  }

  public updateResidentProfile(
    id: string,
    updates: Partial<ResidentProfile>,
    actorRole: UserRole
  ): ResidentProfile | null {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const idx = state.residents.findIndex((r) => r.id === id);
      if (idx === -1) return { result: null };
      const cur = state.residents[idx];

      const updated: ResidentProfile = {
        ...cur,
        name: updates.name !== undefined ? updates.name.trim() : cur.name,
        phone: updates.phone !== undefined ? updates.phone.trim() : cur.phone,
        email: updates.email !== undefined ? updates.email.trim() : cur.email,
        address: updates.address !== undefined ? updates.address.trim() : cur.address,
        apartment: updates.apartment !== undefined ? updates.apartment.trim() : cur.apartment,
        privacyHideFlat:
          updates.privacyHideFlat !== undefined ? Boolean(updates.privacyHideFlat) : cur.privacyHideFlat,
        ward: actorRole === 'admin' && updates.ward !== undefined ? updates.ward : cur.ward,
        society: actorRole === 'admin' && updates.society !== undefined ? updates.society : cur.society,
        status: actorRole === 'admin' && updates.status !== undefined ? updates.status : cur.status,
        version: (cur.version ?? 1) + 1,
        updatedAt: now,
      };

      state.residents[idx] = updated;
      const userObj = state.users.find((u) => u.id === id);
      if (userObj) {
        userObj.name = updated.name;
        userObj.email = updated.email;
        userObj.phone = updated.phone;
        userObj.updatedAt = now;
      }
      state.revision += 1;
      return { mutate: true, result: { resident: structuredClone(updated), revision: state.revision } };
    });

    if (!res) return null;

    eventHub.emitScopedEvent({
      eventType: 'profile_updated',
      revision: res.revision,
      ownerUserId: id,
      publicLeaderboardRefresh: true,
      recordId: id,
      summary: `Profile updated for ${res.resident.name}`,
      privateData: { resident: res.resident },
    });

    return res.resident;
  }

  // ==================== WORKERS ====================

  public getWorkers(): WorkerProfile[] {
    return this.runTransaction((s) => ({ result: structuredClone(s.workers) }));
  }

  public addWorker(data: Partial<WorkerProfile>): WorkerProfile {
    const now = new Date().toISOString();
    const { worker, revision } = this.runTransaction((state) => {
      const newId = data.id || `EL-W-${110 + state.workers.length + 1}`;
      const name = (data.name || 'New Worker').trim();
      const username = (
        data.username ||
        name.toLowerCase().replace(/[^a-z0-9]/g, '') ||
        newId.toLowerCase()
      )
        .trim()
        .toLowerCase();

      if (state.users.some((u) => u.username.toLowerCase() === username || u.id === newId)) {
        throw new Error('UNIQUE constraint failed: worker username or id already exists');
      }

      const newWorker: WorkerProfile = {
        id: newId,
        name,
        username,
        phone: data.phone || '+91 90000 00000',
        email: data.email || `${username}@ecoloop.org`,
        role: data.role || 'Kiosk Attendant',
        zone: data.zone || 'Indiranagar Zone (Ward 14)',
        rating: data.rating ?? 5.0,
        status: data.status || 'active',
        assignedTasksCount: data.assignedTasksCount ?? 0,
        completedTasksCount: data.completedTasksCount ?? 0,
        monthlyStipend: data.monthlyStipend ?? 6500,
        registeredDate: 'Today',
      };

      state.workers.push(newWorker);
      state.users.push({
        id: newWorker.id,
        username: newWorker.username,
        passwordHash: hashPassword('password'),
        role: 'worker',
        name: newWorker.name,
        email: newWorker.email,
        phone: newWorker.phone,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      });
      state.revision += 1;
      return { mutate: true, result: { worker: structuredClone(newWorker), revision: state.revision } };
    });

    eventHub.emitScopedEvent({
      eventType: 'worker_updated',
      revision,
      ownerUserId: worker.id,
      recordId: worker.id,
      summary: `New field worker registered: ${worker.name}`,
    });

    if (this.firestoreRepo && worker.email) {
      void provisionFirebaseAuthUser({
        uid: worker.id,
        email: worker.email,
        displayName: worker.name,
        role: 'worker',
        ecoUserId: worker.id,
      });
    }

    return worker;
  }

  // ==================== WALLET, WITHDRAWALS & AUDIT LEDGER ====================

  public getPayouts(residentId?: string): PayoutRecord[] {
    return this.runTransaction((s) => ({
      result: residentId
        ? structuredClone(s.payouts.filter((p) => p.residentId === residentId))
        : structuredClone(s.payouts),
    }));
  }

  public getPayoutById(payoutId: string): PayoutRecord | undefined {
    return this.runTransaction((s) => {
      const found = s.payouts.find((p) => p.id === payoutId);
      return { result: found ? structuredClone(found) : undefined };
    });
  }

  public getWalletTransactions(residentId?: string): WalletTransactionRecord[] {
    return this.runTransaction((s) => ({
      result: residentId
        ? structuredClone(s.walletTransactions.filter((t) => t.residentId === residentId))
        : structuredClone(s.walletTransactions),
    }));
  }

  private pushNotification(
    state: DatabaseState,
    n: Omit<AppNotification, 'id'> & { id?: string }
  ): void {
    state.notifications.unshift({
      id: n.id || `NOTIF-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      ...n,
    });
  }

  public requestWithdrawal(params: {
    residentId: string;
    amount: number;
    upiId: string;
    idempotencyKey?: string;
    actorId: string;
    actorRole: UserRole;
  }): {
    success: boolean;
    deduplicated?: boolean;
    error?: string;
    code?: string;
    payout?: PayoutRecord;
    newBalance?: number;
    reservedBalance?: number;
    transaction?: WalletTransactionRecord;
  } {
    const amount = Number(Number(params.amount).toFixed(2));
    const cleanUpi = params.upiId.trim();
    const idempotencyKey = params.idempotencyKey?.trim() || undefined;

    if (!Number.isFinite(amount) || amount < 1 || amount > 5000) {
      return {
        success: false,
        code: 'INVALID_AMOUNT',
        error: 'Withdrawal amount must be between ₹1.00 and ₹5,000.00.',
      };
    }

    if (!VPA_REGEX.test(cleanUpi)) {
      return {
        success: false,
        code: 'INVALID_UPI',
        error: 'Invalid UPI ID format. Example: name@okhdfcbank',
      };
    }

    const txResult = this.runTransaction((state) => {
      if (idempotencyKey) {
        const existingPayout = state.payouts.find((p) => p.idempotencyKey === idempotencyKey);
        if (existingPayout) {
          const resObj = state.residents.find((r) => r.id === existingPayout.residentId);
          const txObj = state.walletTransactions.find((t) => t.referenceId === existingPayout.id);
          return {
            result: {
              success: true as const,
              deduplicated: true,
              payout: structuredClone(existingPayout),
              newBalance: Number((resObj?.walletBalance ?? 0).toFixed(2)),
              reservedBalance: Number((resObj?.reservedBalance ?? 0).toFixed(2)),
              transaction: txObj ? structuredClone(txObj) : undefined,
              revision: state.revision,
            },
          };
        }
      }

      const resident = state.residents.find((r) => r.id === params.residentId);
      if (!resident) {
        return {
          result: { success: false as const, code: 'NOT_FOUND', error: 'Resident account not found.' },
        };
      }
      if (resident.status !== 'active') {
        return {
          result: { success: false as const, code: 'ACCOUNT_SUSPENDED', error: 'Account is suspended.' },
        };
      }

      const prevBalance = Number(resident.walletBalance);
      const prevReserved = Number(resident.reservedBalance ?? 0);

      if (amount > prevBalance) {
        return {
          result: {
            success: false as const,
            code: 'INSUFFICIENT_BALANCE',
            error: `Insufficient wallet balance. Available: ₹${prevBalance.toFixed(2)}, Requested: ₹${amount.toFixed(2)}`,
          },
        };
      }

      const newBalance = Number((prevBalance - amount).toFixed(2));
      const newReserved = Number((prevReserved + amount).toFixed(2));
      const now = new Date().toISOString();

      resident.walletBalance = newBalance;
      resident.reservedBalance = newReserved;
      resident.version = (resident.version ?? 1) + 1;
      resident.updatedAt = now;

      const payoutId = `PAY-${Date.now().toString().slice(-6)}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;
      const utr = `UPI${Date.now().toString().slice(-8)}${crypto.randomInt(1000, 9999)}`;
      const authCode = `AUTH-${crypto.randomInt(100000, 999999)}`;

      const payout: PayoutRecord = {
        id: payoutId,
        residentId: resident.id,
        residentName: resident.name,
        amount,
        upiId: cleanUpi,
        utr,
        authCode,
        status: 'pending',
        idempotencyKey,
        timestamp: now,
        createdAt: now,
        updatedAt: now,
      };
      state.payouts.unshift(payout);

      const txId = `TXN-${Date.now().toString().slice(-6)}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;
      const txRecord: WalletTransactionRecord = {
        id: txId,
        residentId: resident.id,
        type: 'withdrawal_reserve',
        amount: -amount,
        previousBalance: prevBalance,
        resultingBalance: newBalance,
        status: 'pending',
        referenceId: payoutId,
        paymentRef: utr,
        idempotencyKey,
        actorId: params.actorId,
        actorRole: params.actorRole,
        reason: `Withdrawal requested & ₹${amount.toFixed(2)} reserved for ${cleanUpi}`,
        createdAt: now,
        updatedAt: now,
      };
      state.walletTransactions.unshift(txRecord);

      this.pushNotification(state, {
        recipientRole: 'resident',
        recipientId: resident.id,
        type: 'payout_processed',
        title: `Withdrawal Requested: ₹${amount.toFixed(2)} (Pending)`,
        message: `₹${amount.toFixed(2)} reserved from wallet for ${cleanUpi}. Ref: ${payoutId} · UTR: ${utr}.`,
        timestamp: now,
        read: false,
        linkId: payoutId,
      });

      this.pushNotification(state, {
        recipientRole: 'admin',
        type: 'payout_processed',
        title: `Withdrawal Pending Approval: ${payoutId}`,
        message: `${resident.name} (${resident.id}) requested ₹${amount.toFixed(2)} to ${cleanUpi}.`,
        timestamp: now,
        read: false,
        linkId: payoutId,
      });

      state.revision += 1;

      return {
        mutate: true,
        result: {
          success: true as const,
          deduplicated: false,
          payout: structuredClone(payout),
          newBalance,
          reservedBalance: newReserved,
          transaction: structuredClone(txRecord),
          revision: state.revision,
        },
      };
    });

    if (txResult.success && !txResult.deduplicated) {
      eventHub.emitScopedEvent({
        eventType: 'withdrawal_requested',
        revision: txResult.revision,
        ownerUserId: params.residentId,
        recordId: txResult.payout!.id,
        summary: `Withdrawal ${txResult.payout!.id} (₹${amount.toFixed(2)}) requested`,
        privateData: {
          payout: txResult.payout,
          walletBalance: txResult.newBalance,
          reservedBalance: txResult.reservedBalance,
        },
      });
      eventHub.emitScopedEvent({
        eventType: 'wallet_balance_updated',
        revision: txResult.revision,
        ownerUserId: params.residentId,
        recordId: params.residentId,
        summary: `Wallet balance updated to ₹${txResult.newBalance!.toFixed(2)}`,
        privateData: {
          walletBalance: txResult.newBalance,
          reservedBalance: txResult.reservedBalance,
        },
      });
    }

    return txResult;
  }

  public transitionWithdrawalStatus(params: {
    payoutId: string;
    targetStatus: WithdrawalStatus;
    actorId: string;
    actorRole: UserRole | 'gateway';
    actorName?: string;
    reason?: string;
    gatewayUtr?: string;
  }): {
    success: boolean;
    error?: string;
    code?: string;
    payout?: PayoutRecord;
    newBalance?: number;
    reservedBalance?: number;
  } {
    const ALLOWED_TRANSITIONS: Record<WithdrawalStatus, WithdrawalStatus[]> = {
      pending: ['approved', 'processing', 'completed', 'rejected', 'failed'],
      approved: ['processing', 'completed', 'rejected', 'failed'],
      processing: ['completed', 'failed', 'rejected'],
      completed: [],
      rejected: [],
      failed: [],
    };

    const result = this.runTransaction((state) => {
      const payout = state.payouts.find((p) => p.id === params.payoutId);
      if (!payout) {
        return { result: { success: false as const, code: 'NOT_FOUND', error: 'Withdrawal record not found.' } };
      }

      const resObj = state.residents.find((r) => r.id === payout.residentId);
      if (!resObj) {
        return { result: { success: false as const, code: 'RESIDENT_NOT_FOUND', error: 'Resident not found.' } };
      }

      if (payout.status === params.targetStatus) {
        return {
          result: {
            success: true as const,
            idempotent: true,
            payout: structuredClone(payout),
            newBalance: Number(resObj.walletBalance.toFixed(2)),
            reservedBalance: Number((resObj.reservedBalance ?? 0).toFixed(2)),
            revision: state.revision,
            residentId: resObj.id,
          },
        };
      }

      if (!ALLOWED_TRANSITIONS[payout.status].includes(params.targetStatus)) {
        return {
          result: {
            success: false as const,
            code: 'INVALID_STATE_TRANSITION',
            error: `Cannot change withdrawal ${payout.id} from '${payout.status}' to '${params.targetStatus}'.`,
          },
        };
      }

      const now = new Date().toISOString();
      const amount = Number(payout.amount);
      const utr = params.gatewayUtr || payout.utr;
      const reviewNote = params.reason?.trim() || payout.reviewNote;

      if (params.targetStatus === 'completed') {
        resObj.reservedBalance = Number(Math.max(0, (resObj.reservedBalance ?? 0) - amount).toFixed(2));
        resObj.version = (resObj.version ?? 1) + 1;
        resObj.updatedAt = now;

        payout.status = 'completed';
        payout.utr = utr;
        payout.reviewedBy = payout.reviewedBy || params.actorId;
        payout.reviewerName = payout.reviewerName || params.actorName || params.actorId;
        if (reviewNote) payout.reviewNote = reviewNote;
        payout.updatedAt = now;
        payout.completedAt = now;

        state.walletTransactions.unshift({
          id: `TXN-${Date.now().toString().slice(-6)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          residentId: resObj.id,
          type: 'withdrawal_complete',
          amount,
          previousBalance: resObj.walletBalance,
          resultingBalance: resObj.walletBalance,
          status: 'completed',
          referenceId: payout.id,
          paymentRef: utr,
          actorId: params.actorId,
          actorRole: params.actorRole,
          reason: reviewNote || `UPI payout settled & completed (UTR: ${utr})`,
          createdAt: now,
          updatedAt: now,
        });

        this.pushNotification(state, {
          recipientRole: 'resident',
          recipientId: resObj.id,
          type: 'payout_processed',
          title: `UPI Payout Completed: ₹${amount.toFixed(2)}`,
          message: `Transfer to ${payout.upiId} is completed. Bank UTR: ${utr}.`,
          timestamp: now,
          read: false,
          linkId: payout.id,
        });
      } else if (params.targetStatus === 'rejected' || params.targetStatus === 'failed') {
        const prevBalance = Number(resObj.walletBalance);
        resObj.walletBalance = Number((prevBalance + amount).toFixed(2));
        resObj.reservedBalance = Number(Math.max(0, (resObj.reservedBalance ?? 0) - amount).toFixed(2));
        resObj.version = (resObj.version ?? 1) + 1;
        resObj.updatedAt = now;

        payout.status = params.targetStatus;
        payout.reviewedBy = params.actorId;
        payout.reviewerName = params.actorName || params.actorId;
        if (params.targetStatus === 'rejected') payout.reviewNote = reviewNote;
        if (params.targetStatus === 'failed') payout.failureReason = reviewNote;
        payout.updatedAt = now;

        state.walletTransactions.unshift({
          id: `TXN-${Date.now().toString().slice(-6)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          residentId: resObj.id,
          type: 'withdrawal_refund',
          amount,
          previousBalance: prevBalance,
          resultingBalance: resObj.walletBalance,
          status: params.targetStatus,
          referenceId: payout.id,
          paymentRef: utr,
          actorId: params.actorId,
          actorRole: params.actorRole,
          reason: `₹${amount.toFixed(2)} restored to wallet (${params.targetStatus}${reviewNote ? `: ${reviewNote}` : ''})`,
          createdAt: now,
          updatedAt: now,
        });

        this.pushNotification(state, {
          recipientRole: 'resident',
          recipientId: resObj.id,
          type: 'payout_processed',
          title: `Withdrawal ${params.targetStatus === 'rejected' ? 'Rejected' : 'Failed'} & Refunded`,
          message: `₹${amount.toFixed(2)} from ${payout.id} has been restored to your wallet.${reviewNote ? ` Reason: ${reviewNote}` : ''}`,
          timestamp: now,
          read: false,
          linkId: payout.id,
        });
      } else {
        payout.status = params.targetStatus;
        payout.reviewedBy = params.actorId;
        payout.reviewerName = params.actorName || params.actorId;
        if (reviewNote) payout.reviewNote = reviewNote;
        payout.updatedAt = now;

        this.pushNotification(state, {
          recipientRole: 'resident',
          recipientId: resObj.id,
          type: 'payout_processed',
          title: `Withdrawal ${params.targetStatus.toUpperCase()}: ₹${amount.toFixed(2)}`,
          message: `Your withdrawal ${payout.id} is now ${params.targetStatus}.${reviewNote ? ` Note: ${reviewNote}` : ''}`,
          timestamp: now,
          read: false,
          linkId: payout.id,
        });
      }

      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          idempotent: false,
          payout: structuredClone(payout),
          newBalance: resObj.walletBalance,
          reservedBalance: resObj.reservedBalance ?? 0,
          revision: state.revision,
          residentId: resObj.id,
        },
      };
    });

    if (result.success && !result.idempotent) {
      const eventMap: Record<WithdrawalStatus, any> = {
        pending: 'withdrawal_requested',
        approved: 'withdrawal_approved',
        processing: 'withdrawal_processing',
        rejected: 'withdrawal_rejected',
        failed: 'withdrawal_failed',
        completed: 'withdrawal_completed',
      };
      eventHub.emitScopedEvent({
        eventType: eventMap[params.targetStatus],
        revision: result.revision,
        ownerUserId: result.residentId,
        recordId: result.payout!.id,
        summary: `Withdrawal ${result.payout!.id} marked ${params.targetStatus}`,
        privateData: {
          payout: result.payout,
          walletBalance: result.newBalance,
          reservedBalance: result.reservedBalance,
        },
      });
      eventHub.emitScopedEvent({
        eventType: 'wallet_balance_updated',
        revision: result.revision,
        ownerUserId: result.residentId,
        recordId: result.residentId,
        summary: `Wallet balance updated to ₹${result.newBalance!.toFixed(2)}`,
        privateData: {
          walletBalance: result.newBalance,
          reservedBalance: result.reservedBalance,
        },
      });
    }

    return result;
  }

  public adjustResidentWalletByAdmin(params: {
    residentId: string;
    amountDelta: number;
    adminId: string;
    adminName: string;
    reason: string;
    idempotencyKey?: string;
  }): {
    success: boolean;
    error?: string;
    newBalance?: number;
    transaction?: WalletTransactionRecord;
  } {
    const cleanReason = params.reason?.trim();
    const delta = Number(Number(params.amountDelta).toFixed(2));
    if (!cleanReason) {
      return { success: false, error: 'Mandatory reason is required for administrative wallet adjustment.' };
    }
    if (!Number.isFinite(delta) || delta === 0) {
      return { success: false, error: 'Adjustment amount must be non-zero.' };
    }

    const txRes = this.runTransaction((state) => {
      if (params.idempotencyKey) {
        const existingTx = state.walletTransactions.find(
          (t) => t.idempotencyKey === params.idempotencyKey
        );
        if (existingTx) {
          const resObj = state.residents.find((r) => r.id === existingTx.residentId);
          return {
            result: {
              success: true as const,
              deduplicated: true,
              newBalance: Number((resObj?.walletBalance ?? 0).toFixed(2)),
              transaction: structuredClone(existingTx),
              revision: state.revision,
            },
          };
        }
      }

      const resObj = state.residents.find((r) => r.id === params.residentId);
      if (!resObj) return { result: { success: false as const, error: 'Resident not found.' } };

      const prevBal = Number(resObj.walletBalance);
      const newBal = Number((prevBal + delta).toFixed(2));
      if (newBal < 0) {
        return {
          result: {
            success: false as const,
            error: `Adjustment would cause negative wallet balance (Current: ₹${prevBal.toFixed(2)}).`,
          },
        };
      }

      const now = new Date().toISOString();
      resObj.walletBalance = newBal;
      if (delta > 0) resObj.lifetimeEarnings = Number((resObj.lifetimeEarnings + delta).toFixed(2));
      resObj.version = (resObj.version ?? 1) + 1;
      resObj.updatedAt = now;

      const txRecord: WalletTransactionRecord = {
        id: `TXN-ADM-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        residentId: resObj.id,
        type: 'admin_adjustment',
        amount: delta,
        previousBalance: prevBal,
        resultingBalance: newBal,
        status: 'completed',
        idempotencyKey: params.idempotencyKey,
        actorId: params.adminId,
        actorRole: 'admin',
        reason: `${params.adminName}: ${cleanReason}`,
        createdAt: now,
        updatedAt: now,
      };
      state.walletTransactions.unshift(txRecord);

      this.pushNotification(state, {
        recipientRole: 'resident',
        recipientId: resObj.id,
        type: 'payout_processed',
        title: `Wallet ${delta >= 0 ? 'Credited' : 'Adjusted'}: ${delta >= 0 ? '+' : ''}₹${delta.toFixed(2)}`,
        message: `Municipal Admin (${params.adminName}) adjustment: ${cleanReason}`,
        timestamp: now,
        read: false,
      });

      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          deduplicated: false,
          newBalance: newBal,
          transaction: structuredClone(txRecord),
          revision: state.revision,
        },
      };
    });

    if (txRes.success && !txRes.deduplicated) {
      eventHub.emitScopedEvent({
        eventType: 'wallet_balance_updated',
        revision: txRes.revision,
        ownerUserId: params.residentId,
        recordId: txRes.transaction!.id,
        summary: `Admin adjusted wallet by ₹${delta.toFixed(2)}`,
        privateData: { walletBalance: txRes.newBalance },
      });
    }

    return txRes;
  }

  // ==================== COMPLAINTS ====================

  public getComplaintById(id: string): Complaint | undefined {
    return this.runTransaction((s) => {
      const found = s.complaints.find((c) => c.id === id);
      return { result: found ? structuredClone(found) : undefined };
    });
  }

  public createComplaint(data: {
    residentId: string;
    residentName: string;
    residentPhone: string;
    residentAddress: string;
    ward: string;
    category: any;
    title: string;
    description: string;
    photoUrl?: string;
    priority?: ComplaintPriority;
    idempotencyKey?: string;
  }): Complaint {
    const now = new Date().toISOString();
    const { complaint, revision, deduplicated } = this.runTransaction((state) => {
      if (data.idempotencyKey) {
        const existing = state.complaints.find((c: any) => c.idempotencyKey === data.idempotencyKey);
        if (existing) {
          return { result: { complaint: structuredClone(existing), revision: state.revision, deduplicated: true } };
        }
      }

      const id = `CMP-2026-${String(82 + state.complaints.length).padStart(3, '0')}`;
      const created: Complaint & { idempotencyKey?: string } = {
        id,
        residentId: data.residentId,
        residentName: data.residentName,
        residentPhone: data.residentPhone,
        residentAddress: data.residentAddress,
        ward: data.ward,
        category: data.category,
        title: data.title,
        description: data.description,
        photoUrl: data.photoUrl,
        priority: data.priority || 'medium',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
        updates: [
          {
            id: `UPD-${Date.now()}-1`,
            timestamp: now,
            authorRole: 'resident',
            authorName: data.residentName,
            message: 'Complaint submitted by resident.',
          },
        ],
        idempotencyKey: data.idempotencyKey,
      };
      state.complaints.unshift(created);

      this.pushNotification(state, {
        recipientRole: 'admin',
        type: 'complaint_created',
        title: `New Request: ${id}`,
        message: `${data.residentName} (${data.ward}): "${data.title}"`,
        timestamp: now,
        read: false,
        linkId: id,
      });

      state.revision += 1;
      return {
        mutate: true,
        result: { complaint: structuredClone(created), revision: state.revision, deduplicated: false },
      };
    });

    if (!deduplicated) {
      eventHub.emitScopedEvent({
        eventType: 'complaint_created',
        revision,
        ownerUserId: complaint.residentId,
        recordId: complaint.id,
        summary: `Complaint ${complaint.id} filed`,
      });
    }
    return complaint;
  }

  public updateComplaint(
    id: string,
    updates: Partial<Complaint> & {
      updateNote?: string;
      updatedBy?: string;
      authorRole?: UserRole;
      commentOnly?: boolean;
    }
  ): Complaint | null {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const idx = state.complaints.findIndex((c) => c.id === id);
      if (idx === -1) return { result: null };
      const cur = state.complaints[idx];
      const nextStatus: ComplaintStatus = updates.status || cur.status;
      const nextWorkerId = updates.assignedWorkerId ?? cur.assignedWorkerId;
      const nextWorkerName = updates.assignedWorkerName ?? cur.assignedWorkerName;

      const updateLogs: ComplaintUpdate[] = [...cur.updates];
      if (updates.updateNote || updates.status || updates.assignedWorkerId || updates.completionProofPhoto) {
        updateLogs.push({
          id: `UPD-${Date.now()}`,
          timestamp: now,
          authorRole: updates.authorRole || 'worker',
          authorName: updates.updatedBy || 'Staff',
          message:
            updates.updateNote ||
            (updates.assignedWorkerId && !cur.assignedWorkerId
              ? `Assigned to ${nextWorkerName || nextWorkerId}.`
              : `Status updated to ${nextStatus.replace('_', ' ').toUpperCase()}.`),
          attachmentUrl: updates.completionProofPhoto,
        });
      }

      if (updates.assignedWorkerId && updates.assignedWorkerId !== cur.assignedWorkerId) {
        const w = state.workers.find((wk) => wk.id === updates.assignedWorkerId);
        if (w) w.assignedTasksCount += 1;
        this.pushNotification(state, {
          recipientRole: 'worker',
          recipientId: updates.assignedWorkerId,
          type: 'complaint_assigned',
          title: `New Assigned Task: ${cur.id}`,
          message: `${cur.title} — ${cur.ward}`,
          timestamp: now,
          read: false,
          linkId: cur.id,
        });
      }

      if (nextStatus === 'resolved' && cur.status !== 'resolved' && nextWorkerId) {
        const w = state.workers.find((wk) => wk.id === nextWorkerId);
        if (w) w.completedTasksCount += 1;
      }

      const updated: Complaint = {
        ...cur,
        priority: updates.priority || cur.priority,
        status: nextStatus,
        assignedWorkerId: nextWorkerId,
        assignedWorkerName: nextWorkerName,
        assignedAt:
          updates.assignedWorkerId && updates.assignedWorkerId !== cur.assignedWorkerId
            ? now
            : cur.assignedAt,
        workerNotes: updates.workerNotes ?? cur.workerNotes,
        completionProofPhoto: updates.completionProofPhoto ?? cur.completionProofPhoto,
        updates: updateLogs,
        updatedAt: now,
      };
      state.complaints[idx] = updated;

      if (!updates.commentOnly) {
        this.pushNotification(state, {
          recipientRole: 'resident',
          recipientId: cur.residentId,
          type: 'status_updated',
          title: `Update on ${cur.id}: ${nextStatus.replace('_', ' ')}`,
          message: updates.updateNote || `Your complaint status is now ${nextStatus.replace('_', ' ')}.`,
          timestamp: now,
          read: false,
          linkId: cur.id,
        });
      }

      state.revision += 1;
      return { mutate: true, result: { complaint: structuredClone(updated), revision: state.revision } };
    });

    if (!res) return null;

    eventHub.emitScopedEvent({
      eventType: 'complaint_status_updated',
      revision: res.revision,
      ownerUserId: res.complaint.residentId,
      workerUserId: res.complaint.assignedWorkerId,
      recordId: res.complaint.id,
      summary: `Complaint ${res.complaint.id} updated (${res.complaint.status})`,
    });

    return res.complaint;
  }

  // ==================== RECYCLING BAGS, VERIFICATION & PERFORMANCE REWARDS ====================

  public getBagsForUser(user: AuthUser): RecyclingBagRecord[] {
    return this.runTransaction((state) => {
      if (user.role === 'admin') return { result: structuredClone(state.recyclingBags) };
      if (user.role === 'worker') {
        return {
          result: state.recyclingBags.map((b) => ({
            ...b,
            rewardBreakdown: undefined,
            rewardCreditedAmount: undefined,
          })),
        };
      }
      return { result: structuredClone(state.recyclingBags.filter((b) => b.residentId === user.id)) };
    });
  }

  public submitRecyclingBag(params: {
    residentId: string;
    bagColor: 'green' | 'blue';
    wasteCategory: WasteMaterialCategory;
    submittedWeightKg: number;
    kioskName?: string;
    idempotencyKey?: string;
    aiAnalysisId?: string;
    aiEstimatedPurityPct?: number;
    aiConfidencePct?: number;
    aiDetectedItems?: any[];
    aiModelUsed?: string;
    isWeightVerifiedByScale?: boolean;
    verificationNotes?: string;
    verificationPhoto?: string;
  }): { success: boolean; bag?: RecyclingBagRecord; deduplicated?: boolean; error?: string } {
    const weight = Number(Number(params.submittedWeightKg).toFixed(1));
    if (!Number.isFinite(weight) || weight <= 0 || weight > 100) {
      return { success: false, error: 'Submitted bag weight must be between 0.1 and 100 kg.' };
    }
    const now = new Date().toISOString();

    const res = this.runTransaction((state) => {
      if (params.idempotencyKey) {
        const existing = state.recyclingBags.find((b) => b.idempotencyKey === params.idempotencyKey);
        if (existing) {
          return {
            result: {
              success: true as const,
              deduplicated: true,
              bag: structuredClone(existing),
              revision: state.revision,
            },
          };
        }
      }

      const resident = state.residents.find((r) => r.id === params.residentId);
      if (!resident) return { result: { success: false as const, error: 'Resident not found.' } };

      const bagId = `BAG-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const newBag: RecyclingBagRecord = {
        id: bagId,
        residentId: resident.id,
        residentName: resident.name,
        ward: resident.ward,
        kioskName: params.kioskName || 'Indiranagar 100ft Rd',
        bagColor: params.bagColor || 'blue',
        wasteCategory: params.wasteCategory || 'plastic',
        submittedWeightKg: weight,
        status: 'pending',
        submittedAt: now,
        idempotencyKey: params.idempotencyKey,
        aiAnalysisId: params.aiAnalysisId,
        aiEstimatedPurityPct: params.aiEstimatedPurityPct,
        aiConfidencePct: params.aiConfidencePct,
        aiDetectedItems: params.aiDetectedItems,
        aiModelUsed: params.aiModelUsed,
        isWeightVerifiedByScale: params.isWeightVerifiedByScale ?? false,
        verificationNotes: params.verificationNotes,
        verificationPhoto: params.verificationPhoto,
      };
      state.recyclingBags.unshift(newBag);

      this.pushNotification(state, {
        recipientRole: 'worker',
        type: 'alert',
        title: `New Bag awaiting verification: ${bagId}`,
        message: `${resident.name} (${resident.ward}) submitted ${weight} kg (${params.wasteCategory}).`,
        timestamp: now,
        read: false,
        linkId: bagId,
      });

      this.pushNotification(state, {
        recipientRole: 'admin',
        type: 'alert',
        title: `Bag Submitted: ${bagId}`,
        message: `${resident.name} submitted ${weight} kg of ${params.wasteCategory}.`,
        timestamp: now,
        read: false,
        linkId: bagId,
      });

      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          deduplicated: false,
          bag: structuredClone(newBag),
          revision: state.revision,
        },
      };
    });

    if (res.success && !res.deduplicated && res.bag) {
      eventHub.emitScopedEvent({
        eventType: 'bag_submitted',
        revision: res.revision,
        ownerUserId: params.residentId,
        notifyWorkers: true,
        recordId: res.bag.id,
        summary: `New recycling bag ${res.bag.id} submitted`,
      });
    }
    return res;
  }

  /**
   * Worker or Admin verifies/corrects a recycling bag.
   * Purity, streak, and wallet rewards are strictly computed server-side from weights & Admin config.
   * Prevents duplicate credits and adjusts wallet cleanly by delta if reverified or rejected.
   */
  public verifyRecyclingBag(params: {
    bagId: string;
    measuredWeightKg?: number;
    acceptedWeightKg?: number;
    rejectedWeightKg?: number;
    wasteCategory?: WasteMaterialCategory;
    notes?: string;
    verificationPhoto?: string;
    rejectBag?: boolean;
    actorId: string;
    actorName: string;
    actorRole: UserRole;
  }): {
    success: boolean;
    bag?: RecyclingBagRecord;
    newBalance?: number;
    error?: string;
  } {
    if (params.actorRole !== 'worker' && params.actorRole !== 'admin') {
      return { success: false, error: 'Only workers or admins can verify bags.' };
    }

    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const bag = state.recyclingBags.find((b) => b.id === params.bagId);
      if (!bag) return { result: { success: false as const, error: 'Recycling bag not found.' } };
      const resident = state.residents.find((r) => r.id === bag.residentId);
      if (!resident) return { result: { success: false as const, error: 'Resident not found.' } };

      const prevCredited = Number(bag.rewardCreditedAmount ?? 0);
      const wasVerified = bag.status === 'verified';
      const prevAcceptedKg = Number(bag.acceptedWeightKg ?? 0);
      const config = state.rewardConfig;

      if (params.rejectBag) {
        const measured = Number(
          Number(params.measuredWeightKg ?? bag.measuredWeightKg ?? bag.submittedWeightKg).toFixed(1)
        );
        const rejWeight = Number(Number(params.rejectedWeightKg ?? measured).toFixed(1));
        bag.status = 'rejected';
        bag.measuredWeightKg = measured;
        bag.acceptedWeightKg = 0;
        bag.rejectedWeightKg = rejWeight;
        bag.purityPct = 0;
        bag.purityCategory = 'Poor';
        bag.isCleanBag = false;
        bag.verifiedAt = now;
        bag.verifiedByWorkerId = params.actorId;
        bag.verifiedByWorkerName = params.actorName;
        bag.verificationNotes = params.notes?.trim() || 'Bag rejected due to heavy contamination.';
        if (params.verificationPhoto) bag.verificationPhoto = params.verificationPhoto;
        bag.rewardBreakdown = {
          bagRewardInr: 0,
          weightRewardInr: 0,
          purityBonusInr: 0,
          streakBonusInr: 0,
          totalRewardInr: 0,
        };
        bag.rewardCreditedAmount = 0;

        // Reverse any prior credit cleanly if correcting previously verified bag to rejected
        if (prevCredited > 0) {
          const prevBal = Number(resident.walletBalance);
          const actualDeduct = Math.min(prevBal, prevCredited);
          resident.walletBalance = Number((prevBal - actualDeduct).toFixed(2));
          resident.lifetimeEarnings = Number(Math.max(0, resident.lifetimeEarnings - prevCredited).toFixed(2));
          state.walletTransactions.unshift({
            id: `TXN-REV-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
            residentId: resident.id,
            type: 'admin_adjustment',
            amount: -actualDeduct,
            previousBalance: prevBal,
            resultingBalance: resident.walletBalance,
            status: 'reversed',
            referenceId: bag.id,
            actorId: params.actorId,
            actorRole: params.actorRole,
            reason: `Bag ${bag.id} corrected to rejected: reversed ₹${prevCredited.toFixed(2)}`,
            createdAt: now,
            updatedAt: now,
          });
        }
        if (wasVerified) {
          resident.totalDeposits = Math.max(0, (resident.totalDeposits || 1) - 1);
          resident.totalKgRecycled = Number(Math.max(0, (resident.totalKgRecycled || 0) - prevAcceptedKg).toFixed(1));

          // Reverse any prior points transactions associated with this bag cleanly
          const priorBagPts = state.pointsTransactions.filter((t) => t.bagId === bag.id);
          const netW = priorBagPts.reduce((s, t) => s + t.weightPoints, 0);
          const netB = priorBagPts.reduce((s, t) => s + t.bagPoints, 0);
          const netP = priorBagPts.reduce((s, t) => s + t.purityBonusPoints, 0);
          const netC = priorBagPts.reduce((s, t) => s + t.consistencyBonusPoints, 0);
          const netTot = Number((netW + netB + netP + netC).toFixed(2));
          if (Math.abs(netTot) >= 0.01) {
            state.pointsTransactions.unshift({
              id: `PTS-REV-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
              residentId: resident.id,
              bagId: bag.id,
              type: 'bag_rejected_reversal',
              weightPoints: Number((-netW).toFixed(2)),
              bagPoints: Number((-netB).toFixed(2)),
              purityBonusPoints: Number((-netP).toFixed(2)),
              consistencyBonusPoints: Number((-netC).toFixed(2)),
              adjustmentPoints: 0,
              totalPoints: -netTot,
              acceptedWeightKg: -prevAcceptedKg,
              verifiedBagsDelta: -1,
              cleanBagsDelta: 0,
              bagPurityPct: 0,
              scoringConfigVersion: state.scoringConfig.version,
              scoringConfigSnapshot: structuredClone(state.scoringConfig),
              timestamp: now,
              createdAt: now,
              actorId: params.actorId,
              actorRole: params.actorRole,
              reason: `Bag ${bag.id} corrected to rejected: reversed ${netTot} points`,
            });
          }
        }

        // Recompute chronological streak safely (rejected bags never affect streak)
        const metrics = computeResidentPerformance({
          bags: state.recyclingBags.filter((b) => b.residentId === resident.id),
          config,
          resident,
          savedMilestones: state.unlockedMilestonesByResident[resident.id] || [],
        });
        resident.cleanStreak = metrics.currentCleanStreak;
        state.unlockedMilestonesByResident[resident.id] = metrics.unlockedMilestones;
        this.syncResidentLeaderboardPoints(state, resident.id);
        resident.version = (resident.version ?? 1) + 1;
        resident.updatedAt = now;

        this.pushNotification(state, {
          recipientRole: 'resident',
          recipientId: resident.id,
          type: 'status_updated',
          title: `Bag ${bag.id} Rejected`,
          message: `${bag.verificationNotes} No reward issued.`,
          timestamp: now,
          read: false,
          linkId: bag.id,
        });

        state.revision += 1;
        return {
          mutate: true,
          result: {
            success: true as const,
            bag: structuredClone(bag),
            newBalance: resident.walletBalance,
            residentId: resident.id,
            revision: state.revision,
          },
        };
      }

      // Standard verification flow
      const measured = Number(Number(params.measuredWeightKg ?? bag.submittedWeightKg).toFixed(2));
      const accepted = Number(Number(params.acceptedWeightKg ?? measured).toFixed(2));
      const rejected =
        params.rejectedWeightKg !== undefined
          ? Number(Number(params.rejectedWeightKg).toFixed(2))
          : Number(Math.max(0, measured - accepted).toFixed(2));

      if (!Number.isFinite(measured) || measured <= 0) {
        return { result: { success: false as const, error: 'Total measured weight must be > 0 kg.' } };
      }
      if (!Number.isFinite(accepted) || accepted < 0 || !Number.isFinite(rejected) || rejected < 0) {
        return { result: { success: false as const, error: 'Accepted and rejected weights must be non-negative.' } };
      }
      if (accepted + rejected > measured + 0.15) {
        return {
          result: {
            success: false as const,
            error: `Accepted (${accepted} kg) + Rejected (${rejected} kg) cannot exceed Total Measured Weight (${measured} kg).`,
          },
        };
      }

      const category = params.wasteCategory || bag.wasteCategory;
      const purityPct = calculateBagPurity(accepted, measured);
      const purityCategory = classifyPurity(purityPct, config);
      const isCleanBag = purityPct >= config.cleanThresholdPct;

      bag.wasteCategory = category;
      bag.measuredWeightKg = measured;
      bag.acceptedWeightKg = accepted;
      bag.rejectedWeightKg = rejected;
      bag.purityPct = purityPct;
      bag.purityCategory = purityCategory;
      bag.isCleanBag = isCleanBag;
      bag.isWeightVerifiedByScale = true;
      bag.status = 'verified';
      if (!bag.verifiedAt) bag.verifiedAt = now;
      bag.verifiedByWorkerId = params.actorId;
      bag.verifiedByWorkerName = params.actorName;
      bag.verificationNotes = params.notes?.trim() || bag.verificationNotes || 'Verified weight & segregation quality.';
      if (params.verificationPhoto) bag.verificationPhoto = params.verificationPhoto;

      // Compute chronological streak up to & including this verified bag.
      // When reverifying an already-verified bag, exclude any milestone originally unlocked by THIS bag
      // so we don't accidentally strip the bag's own milestone bonus on weight correction (and still
      // revoke it cleanly if purity drops below the clean threshold).
      const prevMilestoneOnBag = wasVerified ? bag.milestoneUnlocked : undefined;
      const prevUnlocked = structuredClone(
        (state.unlockedMilestonesByResident[resident.id] || []).filter(
          (m) => m !== prevMilestoneOnBag
        )
      );
      const perf = computeResidentPerformance({
        bags: state.recyclingBags.filter((b) => b.residentId === resident.id),
        config,
        resident,
        savedMilestones: prevUnlocked,
      });

      const { breakdown, milestoneUnlocked } = calculateBagReward({
        bagColor: bag.bagColor,
        measuredWeightKg: measured,
        acceptedWeightKg: accepted,
        purityPct,
        wasteCategory: category,
        isCleanBag,
        newCleanStreak: perf.currentCleanStreak,
        alreadyUnlockedMilestones: prevUnlocked,
        config,
      });

      bag.rewardBreakdown = breakdown;
      bag.rewardCreditedAmount = breakdown.totalRewardInr;
      bag.milestoneUnlocked = milestoneUnlocked;

      // Apply exact delta to wallet (handles first verification OR reverification correction!)
      const delta = Number((breakdown.totalRewardInr - prevCredited).toFixed(2));
      const prevBal = Number(resident.walletBalance);
      const nextBal = Number((prevBal + delta).toFixed(2));
      if (nextBal < 0) {
        return {
          result: {
            success: false as const,
            error: 'Correction would result in negative resident wallet balance.',
          },
        };
      }

      resident.walletBalance = nextBal;
      resident.lifetimeEarnings = Number(Math.max(0, resident.lifetimeEarnings + delta).toFixed(2));
      resident.cleanStreak = perf.currentCleanStreak;
      state.unlockedMilestonesByResident[resident.id] = perf.unlockedMilestones;

      if (!wasVerified) {
        resident.totalDeposits = (resident.totalDeposits || 0) + 1;
        resident.totalKgRecycled = Number(((resident.totalKgRecycled || 0) + accepted).toFixed(1));
      } else {
        resident.totalKgRecycled = Number(
          Math.max(0, (resident.totalKgRecycled || 0) - prevAcceptedKg + accepted).toFixed(1)
        );
      }

      // Calculate and record immutable points transaction using active ScoringConfig (no duplicate points on reverification!)
      const activeScoring = state.scoringConfig;
      const bagPts = calculateBagPointsBreakdown({
        acceptedWeightKg: accepted,
        purityPct,
        isCleanBag,
        cleanStreakAfterBag: perf.currentCleanStreak,
        config: activeScoring,
      });
      const priorBagPts = state.pointsTransactions.filter((t) => t.bagId === bag.id);
      const prevW = priorBagPts.reduce((s, t) => s + t.weightPoints, 0);
      const prevB = priorBagPts.reduce((s, t) => s + t.bagPoints, 0);
      const prevP = priorBagPts.reduce((s, t) => s + t.purityBonusPoints, 0);
      const prevC = priorBagPts.reduce((s, t) => s + t.consistencyBonusPoints, 0);
      const dW = Number((bagPts.weightPoints - prevW).toFixed(2));
      const dB = Number((bagPts.bagPoints - prevB).toFixed(2));
      const dP = Number((bagPts.purityBonusPoints - prevP).toFixed(2));
      const dC = Number((bagPts.consistencyBonusPoints - prevC).toFixed(2));
      const dPtsTotal = Number((dW + dB + dP + dC).toFixed(2));

      if (Math.abs(dPtsTotal) >= 0.01 || !wasVerified) {
        state.pointsTransactions.unshift({
          id: `PTS-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
          residentId: resident.id,
          bagId: bag.id,
          type: wasVerified ? 'bag_reverified_delta' : 'bag_verified',
          weightPoints: dW,
          bagPoints: dB,
          purityBonusPoints: dP,
          consistencyBonusPoints: dC,
          adjustmentPoints: 0,
          totalPoints: dPtsTotal,
          acceptedWeightKg: wasVerified ? Number((accepted - prevAcceptedKg).toFixed(2)) : accepted,
          verifiedBagsDelta: wasVerified ? 0 : 1,
          cleanBagsDelta: wasVerified ? 0 : isCleanBag ? 1 : 0,
          bagPurityPct: purityPct,
          scoringConfigVersion: activeScoring.version,
          scoringConfigSnapshot: structuredClone(activeScoring),
          timestamp: bag.verifiedAt || now,
          createdAt: now,
          actorId: params.actorId,
          actorRole: params.actorRole,
          reason: wasVerified
            ? `Reverification points delta for ${bag.id} (${accepted} kg @ ${purityPct}%)`
            : `Verified bag ${bag.id}: ${accepted} kg @ ${purityPct}% purity (+${dPtsTotal} pts)`,
        });
      }

      this.syncResidentLeaderboardPoints(state, resident.id);
      resident.version = (resident.version ?? 1) + 1;
      resident.updatedAt = now;

      if (Math.abs(delta) >= 0.01) {
        state.walletTransactions.unshift({
          id: `TXN-BAG-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
          residentId: resident.id,
          type: wasVerified ? 'admin_adjustment' : 'deposit_credit',
          amount: delta,
          previousBalance: prevBal,
          resultingBalance: nextBal,
          status: 'completed',
          referenceId: bag.id,
          actorId: params.actorId,
          actorRole: params.actorRole,
          reason: wasVerified
            ? `Reverification adjustment for ${bag.id} (${purityPct}% purity · ${accepted} kg ${category})`
            : `Verified bag ${bag.id}: ${accepted} kg ${category} (${purityPct}% ${purityCategory})${milestoneUnlocked ? ` + ${milestoneUnlocked}-bag streak bonus` : ''}`,
          createdAt: now,
          updatedAt: now,
        });
      }

      this.pushNotification(state, {
        recipientRole: 'resident',
        recipientId: resident.id,
        type: 'payout_processed',
        title: `Bag ${bag.id} Verified: ${purityPct}% Purity (${purityCategory})`,
        message: `${accepted} kg ${category} verified by ${params.actorName}. Wallet credited ${delta >= 0 ? '+' : ''}₹${delta.toFixed(2)}.`,
        timestamp: now,
        read: false,
        linkId: bag.id,
      });

      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          bag: structuredClone(bag),
          newBalance: resident.walletBalance,
          residentId: resident.id,
          revision: state.revision,
        },
      };
    });

    if (res.success && res.bag && res.residentId) {
      eventHub.emitScopedEvent({
        eventType: 'bag_verified',
        revision: res.revision,
        ownerUserId: res.residentId,
        notifyWorkers: true,
        publicLeaderboardRefresh: true,
        recordId: res.bag.id,
        summary: `Bag ${res.bag.id} verified (${res.bag.purityPct}% purity)`,
      });
      eventHub.emitScopedEvent({
        eventType: 'wallet_balance_updated',
        revision: res.revision,
        ownerUserId: res.residentId,
        recordId: res.residentId,
        summary: `Wallet updated to ₹${res.newBalance!.toFixed(2)}`,
      });
      eventHub.emitScopedEvent({
        eventType: 'points_updated',
        revision: res.revision,
        publicLeaderboardRefresh: true,
        ownerUserId: res.residentId,
        recordId: res.bag.id,
        summary: `Leaderboard points recalculated after ${res.bag.id} verification`,
      });
    }

    return res;
  }

  private syncResidentLeaderboardPoints(state: DatabaseState, residentId: string): void {
    const resObj = state.residents.find((r) => r.id === residentId);
    if (!resObj) return;
    const all = computeAllPeriodLeaderboards({
      residents: [resObj],
      bags: state.recyclingBags,
      pointsTransactions: state.pointsTransactions,
      config: state.scoringConfig,
      maskPrivateFlats: false,
    });
    resObj.pointsWeekly = all.weekly[0]?.points ?? 0;
    resObj.pointsMonthly = all.monthly[0]?.points ?? 0;
    resObj.pointsAnnual = all.annual[0]?.points ?? 0;
    resObj.pointsAllTime = all.all_time[0]?.points ?? 0;
  }

  public getLeaderboard(
    period: LeaderboardPeriod,
    currentResidentId?: string,
    maskPrivateFlats = true
  ): LeaderboardEntry[] {
    return this.runTransaction((state) => ({
      result: computeLeaderboardForPeriod({
        residents: state.residents,
        bags: state.recyclingBags,
        pointsTransactions: state.pointsTransactions,
        period,
        config: state.scoringConfig,
        currentResidentId,
        maskPrivateFlats,
      }),
    }));
  }

  public getScoringConfig(): ScoringConfig {
    return this.runTransaction((state) => ({
      result: structuredClone(state.scoringConfig),
    }));
  }

  public updateScoringConfig(
    updates: Partial<ScoringConfig>,
    actorId: string
  ): { success: boolean; scoringConfig?: ScoringConfig; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const next: ScoringConfig = {
        ...state.scoringConfig,
        ...updates,
        version: state.scoringConfig.version + 1,
        updatedAt: now,
      };
      if (
        next.pointsPerKg < 0 ||
        next.pointsPerVerifiedBag < 0 ||
        next.highPurityBonusMultiplier < 0 ||
        next.mediumPurityBonusMultiplier < 0 ||
        next.streak5BonusPoints < 0 ||
        next.streak10BonusPoints < 0
      ) {
        return {
          result: { success: false as const, error: 'Scoring parameters cannot be negative.' },
        };
      }
      if (
        next.highPurityMinPct < 0 ||
        next.highPurityMinPct > 100 ||
        next.mediumPurityMinPct < 0 ||
        next.mediumPurityMinPct > next.highPurityMinPct
      ) {
        return {
          result: {
            success: false as const,
            error: 'Thresholds must satisfy 0 <= Medium Purity % <= High Purity % <= 100.',
          },
        };
      }

      // Preserve all historical pointsTransactions untouched (each keeps its original version!)
      state.scoringConfig = next;
      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          scoringConfig: structuredClone(next),
          revision: state.revision,
        },
      };
    });

    if (res.success && res.scoringConfig) {
      eventHub.emitScopedEvent({
        eventType: 'scoring_config_updated',
        revision: res.revision,
        publicLeaderboardRefresh: true,
        recordId: actorId,
        summary: `Scoring config updated to v${res.scoringConfig.version}`,
      });
    }
    return res;
  }

  public adjustResidentPointsByAdmin(params: {
    residentId: string;
    pointsDelta: number;
    reason: string;
    actorId: string;
    actorName: string;
    idempotencyKey?: string;
  }): { success: boolean; transaction?: PointsTransactionRecord; newAllTimePoints?: number; error?: string } {
    if (!Number.isFinite(params.pointsDelta) || Math.abs(params.pointsDelta) < 0.01) {
      return { success: false, error: 'Non-zero points adjustment required.' };
    }
    if (!params.reason.trim()) {
      return { success: false, error: 'Audit reason is required for points adjustment.' };
    }

    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      if (params.idempotencyKey) {
        const existing = state.pointsTransactions.find(
          (t: any) => t.idempotencyKey === params.idempotencyKey
        );
        if (existing) {
          return { result: { success: true as const, transaction: existing, deduplicated: true, revision: state.revision } };
        }
      }

      const resident = state.residents.find((r) => r.id === params.residentId);
      if (!resident) {
        return { result: { success: false as const, error: 'Resident not found.' } };
      }

      const delta = Number(params.pointsDelta.toFixed(2));
      const tx: PointsTransactionRecord & { idempotencyKey?: string } = {
        id: `PTS-ADJ-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        residentId: resident.id,
        type: 'admin_adjustment',
        weightPoints: 0,
        bagPoints: 0,
        purityBonusPoints: 0,
        consistencyBonusPoints: 0,
        adjustmentPoints: delta,
        totalPoints: delta,
        acceptedWeightKg: 0,
        verifiedBagsDelta: 0,
        cleanBagsDelta: 0,
        scoringConfigVersion: state.scoringConfig.version,
        scoringConfigSnapshot: structuredClone(state.scoringConfig),
        timestamp: now,
        createdAt: now,
        actorId: params.actorId,
        actorRole: 'admin',
        reason: `${params.reason.trim()} (by ${params.actorName})`,
        idempotencyKey: params.idempotencyKey,
      };
      state.pointsTransactions.unshift(tx);
      this.syncResidentLeaderboardPoints(state, resident.id);
      resident.version = (resident.version ?? 1) + 1;
      resident.updatedAt = now;

      this.pushNotification(state, {
        recipientRole: 'resident',
        recipientId: resident.id,
        type: 'points_credited',
        title: `Audited Points Adjustment: ${delta >= 0 ? '+' : ''}${delta} pts`,
        message: `${params.reason.trim()} · Updated leaderboard points.`,
        timestamp: now,
        read: false,
        linkId: tx.id,
      });

      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          transaction: structuredClone(tx),
          newAllTimePoints: resident.pointsAllTime,
          residentId: resident.id,
          revision: state.revision,
        },
      };
    });

    if (res.success && !(res as any).deduplicated) {
      eventHub.emitScopedEvent({
        eventType: 'points_adjusted',
        revision: res.revision,
        ownerUserId: (res as any).residentId,
        publicLeaderboardRefresh: true,
        recordId: res.transaction?.id,
        summary: `Audited points adjustment for ${(res as any).residentId}`,
      });
    }
    return res;
  }

  public recalculatePointsAudit(params: {
    residentId?: string;
    reason: string;
    actorId: string;
    actorName: string;
  }): { success: boolean; adjustedCount: number; error?: string } {
    if (!params.reason.trim()) {
      return { success: false, adjustedCount: 0, error: 'Audit reason is required.' };
    }
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const targetBags = params.residentId
        ? state.recyclingBags.filter((b) => b.residentId === params.residentId && b.status === 'verified')
        : state.recyclingBags.filter((b) => b.status === 'verified');

      const expected = buildPointsTransactionsFromBags({
        bags: targetBags,
        config: state.scoringConfig,
        actorId: params.actorId,
        actorRole: 'admin',
        type: 'audit_recalculation',
      });

      let adjustedCount = 0;
      for (const exp of expected) {
        const prior = state.pointsTransactions.filter((t) => t.bagId === exp.bagId);
        const curW = prior.reduce((s, t) => s + t.weightPoints, 0);
        const curB = prior.reduce((s, t) => s + t.bagPoints, 0);
        const curP = prior.reduce((s, t) => s + t.purityBonusPoints, 0);
        const curC = prior.reduce((s, t) => s + t.consistencyBonusPoints, 0);
        const dW = Number((exp.weightPoints - curW).toFixed(2));
        const dB = Number((exp.bagPoints - curB).toFixed(2));
        const dP = Number((exp.purityBonusPoints - curP).toFixed(2));
        const dC = Number((exp.consistencyBonusPoints - curC).toFixed(2));
        const dTot = Number((dW + dB + dP + dC).toFixed(2));
        if (Math.abs(dTot) >= 0.01) {
          adjustedCount += 1;
          state.pointsTransactions.unshift({
            id: `PTS-AUD-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
            residentId: exp.residentId,
            bagId: exp.bagId,
            type: 'audit_recalculation',
            weightPoints: dW,
            bagPoints: dB,
            purityBonusPoints: dP,
            consistencyBonusPoints: dC,
            adjustmentPoints: 0,
            totalPoints: dTot,
            acceptedWeightKg: 0,
            verifiedBagsDelta: 0,
            cleanBagsDelta: 0,
            bagPurityPct: exp.bagPurityPct,
            scoringConfigVersion: state.scoringConfig.version,
            scoringConfigSnapshot: structuredClone(state.scoringConfig),
            timestamp: exp.timestamp,
            createdAt: now,
            actorId: params.actorId,
            actorRole: 'admin',
            reason: `Audited recalculation (v${state.scoringConfig.version}): ${params.reason.trim()} (by ${params.actorName})`,
          });
        }
      }

      for (const r of state.residents) {
        if (!params.residentId || r.id === params.residentId) {
          this.syncResidentLeaderboardPoints(state, r.id);
        }
      }
      if (adjustedCount > 0) {
        state.revision += 1;
      }
      return {
        mutate: adjustedCount > 0,
        result: { success: true as const, adjustedCount, revision: state.revision },
      };
    });

    if (res.adjustedCount > 0) {
      eventHub.emitScopedEvent({
        eventType: 'points_updated',
        revision: res.revision,
        publicLeaderboardRefresh: true,
        recordId: params.residentId || 'ALL',
        summary: `Audited recalculation updated ${res.adjustedCount} bag records`,
      });
    }
    return res;
  }

  public getRewardConfig(): RecyclingRewardConfig {
    return this.runTransaction((s) => ({ result: structuredClone(s.rewardConfig) }));
  }

  public updateRewardConfig(
    updates: Partial<RecyclingRewardConfig>,
    actorId: string
  ): { success: boolean; config?: RecyclingRewardConfig; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const merged: RecyclingRewardConfig = {
        ...state.rewardConfig,
        ...updates,
        payoutBands: updates.payoutBands
          ? {
              ...(state.rewardConfig.payoutBands || {
                fullMinPct: 90,
                fullMultiplier: 1.0,
                reducedMinPct: 60,
                reducedMultiplier: 0.5,
                lowMinPct: 40,
                lowMultiplier: 0.1,
              }),
              ...updates.payoutBands,
            }
          : state.rewardConfig.payoutBands,
        classificationRules: updates.classificationRules
          ? {
              greenAllowed: Array.isArray(updates.classificationRules.greenAllowed)
                ? updates.classificationRules.greenAllowed
                : state.rewardConfig.classificationRules?.greenAllowed || [],
              blueAllowed: Array.isArray(updates.classificationRules.blueAllowed)
                ? updates.classificationRules.blueAllowed
                : state.rewardConfig.classificationRules?.blueAllowed || [],
            }
          : state.rewardConfig.classificationRules,
        categoryRatesInrPerKg: {
          ...state.rewardConfig.categoryRatesInrPerKg,
          ...(updates.categoryRatesInrPerKg || {}),
        },
        streakMilestoneBonuses: {
          ...state.rewardConfig.streakMilestoneBonuses,
          ...(updates.streakMilestoneBonuses || {}),
        },
        updatedAt: now,
      };

      if (merged.payoutBands) {
        const b = merged.payoutBands;
        if (
          b.lowMinPct < 0 ||
          b.reducedMinPct < b.lowMinPct ||
          b.fullMinPct < b.reducedMinPct ||
          b.fullMinPct > 100 ||
          b.fullMultiplier < 0 ||
          b.reducedMultiplier < 0 ||
          b.lowMultiplier < 0
        ) {
          return {
            result: {
              success: false as const,
              error: 'Payout bands must satisfy 0 <= Low <= Reduced <= Full <= 100 and multipliers >= 0.',
            },
          };
        }
      }

      if (
        merged.cleanThresholdPct < 0 ||
        merged.cleanThresholdPct > 100 ||
        merged.excellentThresholdPct < merged.goodThresholdPct ||
        merged.goodThresholdPct < merged.averageThresholdPct
      ) {
        return {
          result: {
            success: false as const,
            error: 'Thresholds must satisfy 0 <= Average <= Good <= Excellent <= 100.',
          },
        };
      }

      if (
        merged.perVerifiedBagInr < 0 ||
        merged.cleanBagBonusInr < 0 ||
        merged.greenBagRateInrPerKg < 0 ||
        merged.blueBagRateInrPerKg < 0
      ) {
        return { result: { success: false as const, error: 'Reward rates cannot be negative.' } };
      }

      state.rewardConfig = merged;
      state.revision += 1;
      return {
        mutate: true,
        result: { success: true as const, config: structuredClone(merged), revision: state.revision },
      };
    });

    if (res.success && res.config) {
      eventHub.emitScopedEvent({
        eventType: 'reward_config_updated',
        revision: res.revision,
        publicLeaderboardRefresh: true,
        notifyWorkers: true,
        recordId: actorId,
        summary: 'Admin updated recycling reward rules & thresholds',
      });
    }
    return res;
  }

  // ==================== KIOSKS, PICKUPS, FLAGGED BAGS ====================

  public getKiosks(): KioskRecord[] {
    return this.runTransaction((s) => ({ result: structuredClone(s.kiosks) }));
  }

  public getSecurityConfigSnapshot(): SecurityMonitorConfig {
    return this.runTransaction((state) => ({ result: structuredClone(state.securityConfig) }));
  }

  public isMachineControlRestricted(id: string): boolean {
    return this.runTransaction((state) => {
      const k = state.kiosks.find((item) => item.id === id);
      return { result: Boolean(k?.remoteControlsRestricted) };
    });
  }

  public updateKioskStatus(
    id: string,
    updates: { online?: boolean; bagStockChange?: number; binFillPct?: number; workerName?: string }
  ): KioskRecord | null {
    const now = new Date().toISOString();
    let connectivityAlert: SecurityAlertRecord | null = null;
    const res = this.runTransaction((state) => {
      const k = state.kiosks.find((item) => item.id === id);
      if (!k) return { result: null };

      const prevOnline = k.online;
      if (updates.online !== undefined) k.online = updates.online;
      if (updates.bagStockChange !== undefined) {
        k.greenBagStock = Math.max(0, k.greenBagStock + updates.bagStockChange);
        k.blueBagStock = Math.max(0, k.blueBagStock + updates.bagStockChange);
      }
      if (updates.binFillPct !== undefined) {
        k.binFillPct = Math.max(0, Math.min(100, updates.binFillPct));
      }
      k.lastSync = 'Just now';
      k.lastActivityAt = now;

      if (updates.online !== undefined && updates.online !== prevOnline) {
        if (!updates.online) {
          k.securityStatus = k.securityStatus === 'compromised' ? 'compromised' : 'offline';
          connectivityAlert = this.appendSecurityAlertInTx(state, {
            machineId: k.id,
            threatType: 'machine_offline',
            severity: 'informational',
            source: 'network_monitor',
            description: `Machine ${k.id} (${k.location}) transitioned to offline status (${updates.workerName ? `reported by ${updates.workerName}` : 'heartbeat missed'}).`,
            evidenceLog: `endpoint=/api/kiosks/${k.id} | prevOnline=${prevOnline} | nextOnline=false | actor=${updates.workerName || 'system'}`,
          });
        } else {
          if (k.securityStatus === 'offline') {
            k.securityStatus = k.requiresManualInspection ? 'inspection_required' : 'normal';
          }
          connectivityAlert = this.appendSecurityAlertInTx(state, {
            machineId: k.id,
            threatType: 'machine_reconnected',
            severity: 'informational',
            source: 'network_monitor',
            description: `Machine ${k.id} (${k.location}) reconnected to EcoLoop gateway.`,
            evidenceLog: `endpoint=/api/kiosks/${k.id} | prevOnline=${prevOnline} | nextOnline=true | actor=${updates.workerName || 'system'}`,
          });
        }
      }

      if (k.greenBagStock < 40 || k.blueBagStock < 40) {
        const exists = state.notifications.some(
          (n) => n.recipientRole === 'admin' && n.linkId === id && !n.read
        );
        if (!exists) {
          this.pushNotification(state, {
            recipientRole: 'admin',
            type: 'alert',
            title: `⚠️ Kiosk Bag Roll Depletion Alert: ${id}`,
            message: `${k.location} (${k.ward}) has only ${k.greenBagStock} Green and ${k.blueBagStock} Blue rolls left. Alert a field worker to refill.`,
            timestamp: now,
            read: false,
            linkId: id,
          });
        }
      } else {
        for (const c of state.complaints) {
          if (
            c.category === 'Damaged / Missing Bag Rolls' &&
            c.title.includes(id) &&
            c.status !== 'resolved'
          ) {
            c.status = 'resolved';
            c.updatedAt = now;
            c.updates.push({
              id: `UPD-${Date.now()}`,
              timestamp: now,
              authorRole: 'worker',
              authorName: updates.workerName || c.assignedWorkerName || 'Field Attendant',
              message: `Kiosk dispenser restocked. Current stock: ${k.greenBagStock} Green / ${k.blueBagStock} Blue rolls.`,
            });
          }
        }
      }

      state.revision += 1;
      return { mutate: true, result: { kiosk: structuredClone(k), revision: state.revision } };
    });

    if (!res) return null;
    eventHub.emitScopedEvent({
      eventType: 'kiosk_updated',
      revision: res.revision,
      notifyWorkers: true,
      recordId: id,
      summary: `Kiosk ${id} updated`,
    });
    if (connectivityAlert) {
      this.emitSecurityAlertSse(connectivityAlert, res.revision, 'security_alert_created');
    }
    return res.kiosk;
  }

  public dispatchWorkerToRefillKiosk(params: {
    kioskId: string;
    workerId: string;
    adminNotes?: string;
  }): { success: boolean; complaintId?: string; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const kiosk = state.kiosks.find((k) => k.id === params.kioskId);
      if (!kiosk) return { result: { success: false as const, error: 'Kiosk not found' } };
      const worker = state.workers.find((w) => w.id === params.workerId);
      if (!worker) return { result: { success: false as const, error: 'Worker not found' } };

      const complaintId = `CMP-2026-${String(82 + state.complaints.length).padStart(3, '0')}`;
      state.complaints.unshift({
        id: complaintId,
        residentId: 'ADMIN-SYS',
        residentName: 'Municipal Administrator',
        residentPhone: '+91 80 2266 0000',
        residentAddress: `${kiosk.location}, ${kiosk.ward}`,
        ward: kiosk.ward,
        category: 'Damaged / Missing Bag Rolls',
        title: `Emergency Bag Roll Refill: ${kiosk.id} (${kiosk.location})`,
        description: `Bags inside dispenser are depleted (${kiosk.greenBagStock} Green, ${kiosk.blueBagStock} Blue left). Refill +50 rolls.${params.adminNotes ? ` Note: ${params.adminNotes}` : ''}`,
        priority: 'urgent',
        status: 'in_progress',
        createdAt: now,
        updatedAt: now,
        assignedWorkerId: worker.id,
        assignedWorkerName: worker.name,
        assignedAt: now,
        workerNotes: `Refill order issued by Municipal Admin. Assigned to ${worker.name}.`,
        updates: [
          {
            id: `UPD-${Date.now()}-1`,
            timestamp: now,
            authorRole: 'admin',
            authorName: 'Municipal Administrator',
            message: `Automated alert: Low bag roll stock at ${kiosk.id}. Dispatched ${worker.name} for refill.`,
          },
        ],
      });
      worker.assignedTasksCount += 1;

      this.pushNotification(state, {
        recipientRole: 'worker',
        recipientId: worker.id,
        type: 'complaint_assigned',
        title: `🚨 Urgent Task: Restock Bag Rolls at ${kiosk.id}`,
        message: `Dispenser bags are depleted at ${kiosk.location} (${kiosk.ward}). Please load 50 rolls immediately.`,
        timestamp: now,
        read: false,
        linkId: complaintId,
      });

      this.pushNotification(state, {
        recipientRole: 'admin',
        type: 'status_updated',
        title: `Worker Dispatched: ${worker.name} → ${kiosk.id}`,
        message: `Refill order ${complaintId} dispatched to ${worker.name}.`,
        timestamp: now,
        read: false,
        linkId: complaintId,
      });

      state.revision += 1;
      return {
        mutate: true,
        result: { success: true as const, complaintId, workerId: worker.id, revision: state.revision },
      };
    });

    if (res.success) {
      eventHub.emitScopedEvent({
        eventType: 'task_status_updated',
        revision: res.revision,
        workerUserId: res.workerId,
        recordId: res.complaintId,
        summary: `Refill task ${res.complaintId} dispatched`,
      });
    }
    return res;
  }

  public updatePickup(id: string, status: any): PickupTask | null {
    const res = this.runTransaction((state) => {
      const p = state.pickups.find((pk) => pk.id === id);
      if (!p) return { result: null };
      p.status = status;
      state.revision += 1;
      return { mutate: true, result: { pickup: structuredClone(p), revision: state.revision } };
    });
    if (!res) return null;
    eventHub.emitScopedEvent({
      eventType: 'task_status_updated',
      revision: res.revision,
      notifyWorkers: true,
      recordId: id,
      summary: `Pickup ${id} marked ${status}`,
    });
    return res.pickup;
  }

  public reviewFlaggedBag(
    bagId: string,
    decision: 'approved_full' | 'confirmed_reduced' | 'rejected'
  ): FlaggedBagRecord | null {
    const res = this.runTransaction((state) => {
      const b = state.flaggedBags.find((fb) => fb.id === bagId);
      if (!b) return { result: null };
      b.reviewStatus = decision;
      state.revision += 1;
      return { mutate: true, result: { bag: structuredClone(b), revision: state.revision } };
    });
    if (!res) return null;
    eventHub.emitScopedEvent({
      eventType: 'flagged_bag_updated',
      revision: res.revision,
      recordId: bagId,
      summary: `Flagged bag ${bagId} reviewed: ${decision}`,
    });
    return res.bag;
  }

  // ==================== GAMIFICATION & REWARDS ====================

  public updateSinglePointRule(activity: RecyclingActivityType, pointsPerUnit: number): PointsRuleConfig[] {
    const { pointsConfig, revision } = this.runTransaction((state) => {
      const rule = state.pointsConfig.find((r) => r.activity === activity);
      if (rule) rule.pointsPerUnit = Math.max(1, Math.round(pointsPerUnit));
      state.revision += 1;
      return {
        mutate: true,
        result: { pointsConfig: structuredClone(state.pointsConfig), revision: state.revision },
      };
    });
    eventHub.emitScopedEvent({
      eventType: 'points_updated',
      revision,
      publicLeaderboardRefresh: true,
      recordId: activity,
      summary: `Points rule updated for ${activity}`,
    });
    return pointsConfig;
  }

  public verifyContribution(params: {
    residentId: string;
    workerId: string;
    workerName: string;
    role: 'worker' | 'admin';
    activity: RecyclingActivityType;
    weightKg?: number;
    notes?: string;
    proofPhoto?: string;
    idempotencyKey?: string;
  }): {
    success: boolean;
    record?: RecyclingVerificationRecord;
    pointsAwarded: number;
    error?: string;
  } {
    if (params.role !== 'admin') {
      return {
        success: false,
        pointsAwarded: 0,
        error: 'Permission Denied: Only municipal pilot administrators may certify recycling contributions.',
      };
    }

    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      if (params.idempotencyKey) {
        const existing = state.verifications.find((v: any) => v.idempotencyKey === params.idempotencyKey);
        if (existing) {
          return {
            result: {
              success: true as const,
              deduplicated: true,
              pointsAwarded: existing.pointsAwarded,
              record: structuredClone(existing),
              revision: state.revision,
            },
          };
        }
      }

      const resident = state.residents.find((r) => r.id === params.residentId);
      if (!resident) return { result: { success: false as const, pointsAwarded: 0, error: 'Resident not found.' } };

      const rule = state.pointsConfig.find((r) => r.activity === params.activity);
      const rate = rule ? rule.pointsPerUnit : 10;
      const pointsAwarded =
        rule?.unit === 'kg'
          ? Math.round((params.weightKg && params.weightKg > 0 ? params.weightKg : 1) * rate)
          : rate;

      state.pointsTransactions.unshift({
        id: `PTS-MAN-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        residentId: resident.id,
        type: 'admin_adjustment',
        weightPoints: 0,
        bagPoints: 0,
        purityBonusPoints: 0,
        consistencyBonusPoints: 0,
        adjustmentPoints: pointsAwarded,
        totalPoints: pointsAwarded,
        acceptedWeightKg: Number(params.weightKg ?? 0),
        verifiedBagsDelta: 0,
        cleanBagsDelta: 0,
        scoringConfigVersion: state.scoringConfig.version,
        scoringConfigSnapshot: structuredClone(state.scoringConfig),
        timestamp: now,
        createdAt: now,
        actorId: params.workerId,
        actorRole: 'admin',
        reason: `Verified contribution (${rule?.labelEn || params.activity})${params.notes ? `: ${params.notes}` : ''}`,
      });
      this.syncResidentLeaderboardPoints(state, resident.id);
      if (params.weightKg && params.weightKg > 0) {
        resident.totalKgRecycled = Number(((resident.totalKgRecycled || 0) + params.weightKg).toFixed(1));
      }
      resident.version = (resident.version ?? 1) + 1;
      resident.updatedAt = now;

      const record: RecyclingVerificationRecord & { idempotencyKey?: string } = {
        id: `VERIF-${Date.now()}-${crypto.randomInt(100, 999)}`,
        residentId: resident.id,
        residentName: resident.name,
        society: resident.society || 'Green Glen Apartments',
        flatNumber: resident.apartment,
        verifiedByWorkerId: params.workerId,
        verifiedByWorkerName: params.workerName,
        verifiedByRole: 'admin',
        timestamp: now,
        activity: params.activity,
        weightKg: params.weightKg,
        pointsAwarded,
        notes: params.notes,
        proofPhoto: params.proofPhoto,
        idempotencyKey: params.idempotencyKey,
      };
      state.verifications.unshift(record);

      const actLabel = rule?.labelEn || params.activity;
      this.pushNotification(state, {
        recipientRole: 'resident',
        recipientId: resident.id,
        type: 'points_credited',
        title: `🌟 +${pointsAwarded} Recycling Points Credited!`,
        message: `${params.workerName} verified ${params.weightKg ? `${params.weightKg} kg of ` : ''}${actLabel}. Your rank has updated!`,
        timestamp: now,
        read: false,
        linkId: record.id,
      });

      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          deduplicated: false,
          pointsAwarded,
          record: structuredClone(record),
          revision: state.revision,
        },
      };
    });

    if (res.success && !res.deduplicated) {
      eventHub.emitScopedEvent({
        eventType: 'points_updated',
        revision: res.revision,
        ownerUserId: params.residentId,
        publicLeaderboardRefresh: true,
        recordId: res.record!.id,
        summary: `+${res.pointsAwarded} pts verified`,
      });
    }
    return res;
  }

  public issueCertificate(data: {
    recipientId: string;
    periodType: 'monthly' | 'yearly' | 'special';
    title: string;
    description: string;
    period: string;
    verifiedBy: string;
    badgeType?: 'gold' | 'silver' | 'bronze' | 'green';
  }): CertificateRecord | null {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const resident = state.residents.find((r) => r.id === data.recipientId);
      if (!resident) return { result: null };

      const cert: CertificateRecord = {
        id: `CERT-${Date.now()}-${crypto.randomInt(100, 999)}`,
        recipientId: resident.id,
        recipientName: resident.name,
        society: resident.society || 'Green Glen Apartments',
        periodType: data.periodType,
        title: data.title,
        description: data.description,
        period: data.period,
        issuedDate: now,
        verifiedBy: data.verifiedBy,
        totalKgRecycled: resident.totalKgRecycled,
        totalPointsEarned: resident.pointsAllTime,
        certificateNumber: `ECL-${data.periodType.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-6)}`,
        badgeType: data.badgeType || 'gold',
      };
      state.certificates.unshift(cert);

      this.pushNotification(state, {
        recipientRole: 'resident',
        recipientId: resident.id,
        type: 'certificate_issued',
        title: '🏆 New Certificate of Appreciation Awarded!',
        message: `Congratulations! You received "${cert.title}" for ${cert.period}.`,
        timestamp: now,
        read: false,
        linkId: cert.id,
      });

      state.revision += 1;
      return { mutate: true, result: { cert: structuredClone(cert), revision: state.revision } };
    });

    if (!res) return null;
    eventHub.emitScopedEvent({
      eventType: 'certificate_issued',
      revision: res.revision,
      ownerUserId: data.recipientId,
      recordId: res.cert.id,
      summary: `Certificate issued: ${res.cert.title}`,
    });
    return res.cert;
  }

  public redeemReward(params: {
    residentId: string;
    rewardId: string;
    idempotencyKey?: string;
  }): { success: boolean; redemption?: RewardRedemption; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      if (params.idempotencyKey) {
        const existing = state.redemptions.find((r: any) => r.idempotencyKey === params.idempotencyKey);
        if (existing) {
          return {
            result: {
              success: true as const,
              deduplicated: true,
              redemption: structuredClone(existing),
              revision: state.revision,
            },
          };
        }
      }

      const resident = state.residents.find((r) => r.id === params.residentId);
      if (!resident) return { result: { success: false as const, error: 'Resident profile not found.' } };
      const reward = state.rewards.find((r) => r.id === params.rewardId);
      if (!reward) return { result: { success: false as const, error: 'Selected reward not found.' } };
      if (reward.availableStock <= 0) {
        return { result: { success: false as const, error: 'Reward item is currently out of stock.' } };
      }
      if ((resident.pointsAllTime || 0) < reward.pointsCost) {
        return {
          result: {
            success: false as const,
            error: `Insufficient recycling points. Need ${reward.pointsCost}, have ${resident.pointsAllTime}.`,
          },
        };
      }

      resident.pointsAllTime -= reward.pointsCost;
      resident.version = (resident.version ?? 1) + 1;
      resident.updatedAt = now;
      reward.availableStock -= 1;

      const code = `ECL-${String(reward.category).toUpperCase().slice(0, 3)}-${crypto.randomInt(10000, 99999)}`;
      const redemption: RewardRedemption & { idempotencyKey?: string } = {
        id: `RED-${Date.now()}-${crypto.randomInt(100, 999)}`,
        residentId: resident.id,
        residentName: resident.name,
        rewardId: reward.id,
        rewardTitle: reward.title,
        pointsSpent: reward.pointsCost,
        redemptionCode: code,
        status: 'active',
        timestamp: now,
        idempotencyKey: params.idempotencyKey,
      };
      state.redemptions.unshift(redemption);

      this.pushNotification(state, {
        recipientRole: 'resident',
        recipientId: resident.id,
        type: 'reward_redeemed',
        title: `🎁 Reward Claimed: ${reward.title}`,
        message: `Use code ${code} to claim your reward. ${reward.pointsCost} points deducted.`,
        timestamp: now,
        read: false,
        linkId: redemption.id,
      });

      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          deduplicated: false,
          redemption: structuredClone(redemption),
          revision: state.revision,
        },
      };
    });

    if (res.success && !res.deduplicated) {
      eventHub.emitScopedEvent({
        eventType: 'reward_redeemed',
        revision: res.revision,
        ownerUserId: params.residentId,
        publicLeaderboardRefresh: true,
        recordId: res.redemption!.id,
        summary: `Reward redeemed: ${res.redemption!.rewardTitle}`,
      });
    }
    return res;
  }

  // ==================== NOTIFICATIONS ====================

  public getNotifications(role?: string, userId?: string): AppNotification[] {
    return this.runTransaction((s) => ({
      result: s.notifications
        .filter((n) => {
          if (!role) return true;
          if (n.recipientRole !== role) return false;
          if (userId && n.recipientId && n.recipientId !== userId) return false;
          return true;
        })
        .map((n) => ({ ...n })),
    }));
  }

  public markNotificationAsRead(id: string, user: AuthUser): boolean {
    const res = this.runTransaction((state) => {
      const n = state.notifications.find((item) => item.id === id);
      if (!n) return { result: { ok: false } };
      if (user.role !== 'admin') {
        if (n.recipientRole !== user.role) return { result: { ok: false } };
        if (n.recipientId && n.recipientId !== user.id) return { result: { ok: false } };
      }
      n.read = true;
      state.revision += 1;
      return { mutate: true, result: { ok: true, revision: state.revision } };
    });

    if (res.ok && res.revision) {
      eventHub.emitScopedEvent({
        eventType: 'notification_updated',
        revision: res.revision,
        ownerUserId: user.id,
        recordId: id,
      });
    }
    return res.ok;
  }

  public markAllNotificationsRead(user: AuthUser): void {
    const rev = this.runTransaction((state) => {
      for (const n of state.notifications) {
        if (n.recipientRole === user.role && (!n.recipientId || n.recipientId === user.id)) {
          n.read = true;
        }
      }
      state.revision += 1;
      return { mutate: true, result: state.revision };
    });
    eventHub.emitScopedEvent({
      eventType: 'notification_updated',
      revision: rev,
      ownerUserId: user.id,
    });
  }

  // ==================== MACHINE SECURITY, TAMPER DETECTION & TELEMETRY ====================

  private formatAlertTitle(
    machineId: string,
    threatType: SecurityThreatCategory,
    severity: SecuritySeverity,
    isSimulated: boolean
  ): string {
    const prefix = isSimulated ? '[SIMULATED TEST] ' : '';
    switch (threatType) {
      case 'physical_impact':
        return `${prefix}⚠️ CRITICAL: Possible physical damage detected on Machine #${machineId}.`;
      case 'enclosure_tamper':
        return `${prefix}⚠️ ${severity === 'critical' ? 'CRITICAL' : 'WARNING'}: Machine enclosure opened unexpectedly (#${machineId}).`;
      case 'abnormal_vibration':
        return `${prefix}⚠️ WARNING: Unusual vibration detected on Machine #${machineId}.`;
      case 'unauthorized_relocation':
        return `${prefix}🚨 CRITICAL: Unauthorized movement or relocation on Machine #${machineId}.`;
      case 'power_disconnect':
        return `${prefix}🔌 ALERT: Unexpected power disconnection detected on Machine #${machineId}.`;
      case 'sensor_tamper':
        return `${prefix}⚠️ CRITICAL: Sensor wiring or telemetry tampering suspected on Machine #${machineId}.`;
      case 'unusual_shutdown':
        return `${prefix}⚠️ WARNING: Unusual machine shutdown or restart on Machine #${machineId}.`;
      case 'failed_auth_burst':
        return `${prefix}🛡️ SECURITY ALERT: Multiple failed authentication attempts detected.`;
      case 'unauthorized_access':
        return `${prefix}🚨 SECURITY ALERT: Unauthorized access attempt detected.`;
      case 'suspicious_api_traffic':
        return `${prefix}🛡️ SECURITY ALERT: Abnormal API request burst detected.`;
      case 'unauthorized_config_change':
        return `${prefix}🚨 SECURITY ALERT: Unauthorized configuration change blocked.`;
      case 'firmware_mismatch':
        return `${prefix}⚠️ CRITICAL: Unexpected firmware or software checksum mismatch (#${machineId}).`;
      case 'unauthorized_device_connection':
        return `${prefix}🚨 SECURITY ALERT: Unauthorized machine connection attempt on #${machineId}.`;
      case 'restricted_control_attempt':
        return `${prefix}🚨 CRITICAL: Restricted machine control attempt blocked on #${machineId}.`;
      case 'machine_offline':
        return `${prefix}🔌 INFO: Machine #${machineId} went offline.`;
      case 'machine_reconnected':
        return `${prefix}✅ INFO: Machine #${machineId} reconnected online.`;
      case 'authorized_maintenance':
      default:
        return `${prefix}🔧 INFO: Authorized maintenance notice on Machine #${machineId}.`;
    }
  }

  private emitSecurityAlertSse(
    alert: SecurityAlertRecord,
    revision: number,
    eventType: 'security_alert_created' | 'security_alert_updated' | 'machine_security_updated'
  ): void {
    eventHub.emitScopedEvent({
      eventType,
      revision,
      recordId: alert.id,
      summary: `${alert.severity.toUpperCase()}: ${alert.title} (${alert.machineId})`,
    });
  }

  private recomputeKioskSecurityStateInTx(state: DatabaseState, kiosk: KioskRecord): void {
    const openAlerts = state.securityAlerts.filter(
      (a) => a.machineId === kiosk.id && a.status !== 'resolved'
    );
    const hasCritical = openAlerts.some((a) => a.severity === 'critical');
    const hasWarning = openAlerts.some((a) => a.severity === 'warning');

    if (hasCritical) {
      kiosk.securityStatus = 'compromised';
      if (state.securityConfig.autoRestrictControlsOnCritical) {
        kiosk.remoteControlsRestricted = true;
      }
      if (state.securityConfig.requireManualInspectionClearance) {
        kiosk.requiresManualInspection = true;
      }
    } else if (kiosk.requiresManualInspection) {
      kiosk.securityStatus = 'inspection_required';
    } else if (hasWarning) {
      kiosk.securityStatus = 'warning';
    } else if (!kiosk.online) {
      kiosk.securityStatus = 'offline';
    } else {
      kiosk.securityStatus = 'normal';
    }
  }

  private appendSecurityAlertInTx(
    state: DatabaseState,
    params: {
      machineId: string;
      threatType: SecurityThreatCategory;
      severity?: SecuritySeverity;
      source: SecurityDetectionSource;
      isSimulated?: boolean;
      title?: string;
      description: string;
      evidenceLog: string;
      actorId?: string;
      actorName?: string;
    }
  ): SecurityAlertRecord {
    const now = new Date().toISOString();
    const kiosk = state.kiosks.find((k) => k.id === params.machineId);
    const meta = THREAT_CATALOG[params.threatType];
    const severity: SecuritySeverity = params.severity || meta?.defaultSeverity || 'warning';
    const isSimulated = Boolean(params.isSimulated || params.source === 'simulated_test');

    const machineName = kiosk?.name || (kiosk ? `EcoLoop Kiosk ${kiosk.id}` : 'EcoLoop Portal & API Gateway');
    const machineLocation = kiosk?.location || 'Municipal Control Plane';
    const machineWard = kiosk?.ward || 'System';

    if (kiosk) {
      kiosk.lastActivityAt = now;
      if (severity === 'critical') {
        kiosk.securityStatus = 'compromised';
        if (state.securityConfig.autoRestrictControlsOnCritical) {
          kiosk.remoteControlsRestricted = true;
        }
        if (state.securityConfig.requireManualInspectionClearance) {
          kiosk.requiresManualInspection = true;
        }
      } else if (severity === 'warning' && kiosk.securityStatus !== 'compromised') {
        kiosk.securityStatus = 'warning';
      }
    }

    const machineStatusSnapshot: MachineSecurityStatus =
      kiosk?.securityStatus || 'normal';

    const title =
      params.title ||
      this.formatAlertTitle(params.machineId, params.threatType, severity, isSimulated);

    const alert: SecurityAlertRecord = {
      id: `SEC-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      machineId: params.machineId,
      machineName,
      machineLocation,
      machineWard,
      threatType: params.threatType,
      severity,
      status: 'active',
      source: params.source,
      isSimulated,
      title,
      description: params.description,
      evidenceLog: params.evidenceLog,
      machineStatusSnapshot,
      detectedAt: now,
      investigationNotes: [],
    };

    state.securityAlerts.unshift(alert);
    if (state.securityAlerts.length > 250) {
      state.securityAlerts = state.securityAlerts.slice(0, 250);
    }

    state.securityAuditLogs.unshift({
      id: `SECAUD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      alertId: alert.id,
      machineId: alert.machineId,
      actorId: params.actorId || 'SYSTEM-MONITOR',
      actorName: params.actorName || (isSimulated ? 'Admin Test Simulator' : 'EcoLoop Security Monitor'),
      action: isSimulated ? 'SECURITY_SIMULATION_TRIGGERED' : 'SECURITY_ALERT_DETECTED',
      details: `[${severity.toUpperCase()}] ${title} — ${params.description}`,
      createdAt: now,
    });
    if (state.securityAuditLogs.length > 500) {
      state.securityAuditLogs = state.securityAuditLogs.slice(0, 500);
    }

    this.pushNotification(state, {
      recipientRole: 'admin',
      type: severity === 'informational' ? 'status_updated' : 'alert',
      title,
      message: `${machineName} (${machineLocation}) · ${params.description} [Status: ${machineStatusSnapshot.toUpperCase()} · Evidence: ${params.evidenceLog.slice(0, 140)}]`,
      timestamp: now,
      read: false,
      linkId: alert.id,
    });

    return alert;
  }

  public recordBackendSecurityEvent(params: {
    machineId?: string;
    threatType: SecurityThreatCategory;
    severity?: SecuritySeverity;
    source?: SecurityDetectionSource;
    description: string;
    evidenceLog: string;
    actorId?: string;
    actorName?: string;
  }): SecurityAlertRecord {
    const res = this.runTransaction((state) => {
      const targetMachineId = params.machineId || state.kiosks[0]?.id || 'PORTAL-AUTH';
      const alert = this.appendSecurityAlertInTx(state, {
        machineId: targetMachineId,
        threatType: params.threatType,
        severity: params.severity,
        source: params.source || 'backend_security',
        description: params.description,
        evidenceLog: params.evidenceLog,
        actorId: params.actorId,
        actorName: params.actorName,
      });
      state.revision += 1;
      return { mutate: true, result: { alert: structuredClone(alert), revision: state.revision } };
    });

    this.emitSecurityAlertSse(res.alert, res.revision, 'security_alert_created');
    return res.alert;
  }

  public getSecurityOverviewForAdmin() {
    const snap = this.runTransaction((state) => ({
      result: {
        kiosks: structuredClone(state.kiosks),
        securityAlerts: structuredClone(state.securityAlerts),
        securityAuditLogs: structuredClone(state.securityAuditLogs),
        securityConfig: structuredClone(state.securityConfig),
        revision: state.revision,
      },
    }));
    const machines = snap.kiosks.map((k) => ({ ...k }));
    const alerts = snap.securityAlerts;
    const activeAlerts = alerts.filter((a) => a.status !== 'resolved');
    const summary = {
      totalMachines: machines.length,
      onlineMachines: machines.filter((m) => m.online).length,
      offlineMachines: machines.filter((m) => !m.online).length,
      activeAlertsCount: activeAlerts.length,
      criticalAlertsCount: activeAlerts.filter((a) => a.severity === 'critical').length,
      resolvedAlertsCount: alerts.filter((a) => a.status === 'resolved').length,
      machinesRequiringInspection: machines.filter(
        (m) => m.requiresManualInspection || m.remoteControlsRestricted
      ).length,
    };

    return {
      summary,
      machines,
      alerts,
      auditLogs: snap.securityAuditLogs,
      config: snap.securityConfig,
      revision: snap.revision,
    };
  }

  public updateSecurityConfig(
    patch: Partial<SecurityMonitorConfig>,
    adminUser: AuthUser
  ): { success: boolean; config?: SecurityMonitorConfig; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const prev = state.securityConfig;
      const next: SecurityMonitorConfig = {
        ...prev,
        failedLoginThreshold:
          patch.failedLoginThreshold !== undefined
            ? Math.max(2, Math.min(20, Math.round(Number(patch.failedLoginThreshold) || 3)))
            : prev.failedLoginThreshold,
        abnormalApiBurstThreshold:
          patch.abnormalApiBurstThreshold !== undefined
            ? Math.max(5, Math.min(500, Math.round(Number(patch.abnormalApiBurstThreshold) || 25)))
            : prev.abnormalApiBurstThreshold,
        offlineTimeoutMinutes:
          patch.offlineTimeoutMinutes !== undefined
            ? Math.max(1, Math.min(240, Math.round(Number(patch.offlineTimeoutMinutes) || 10)))
            : prev.offlineTimeoutMinutes,
        vibrationThresholdG:
          patch.vibrationThresholdG !== undefined
            ? Math.max(0.5, Math.min(10, Number(Number(patch.vibrationThresholdG).toFixed(2)) || 2.5))
            : prev.vibrationThresholdG,
        enableAudioAlerts:
          patch.enableAudioAlerts !== undefined ? Boolean(patch.enableAudioAlerts) : prev.enableAudioAlerts,
        enableEmailDigest:
          patch.enableEmailDigest !== undefined ? Boolean(patch.enableEmailDigest) : prev.enableEmailDigest,
        enableSmsCritical:
          patch.enableSmsCritical !== undefined ? Boolean(patch.enableSmsCritical) : prev.enableSmsCritical,
        alertEmailRecipient:
          typeof patch.alertEmailRecipient === 'string' && patch.alertEmailRecipient.trim()
            ? patch.alertEmailRecipient.trim()
            : prev.alertEmailRecipient,
        alertSmsRecipient:
          typeof patch.alertSmsRecipient === 'string' && patch.alertSmsRecipient.trim()
            ? patch.alertSmsRecipient.trim()
            : prev.alertSmsRecipient,
        autoRestrictControlsOnCritical:
          patch.autoRestrictControlsOnCritical !== undefined
            ? Boolean(patch.autoRestrictControlsOnCritical)
            : prev.autoRestrictControlsOnCritical,
        requireManualInspectionClearance:
          patch.requireManualInspectionClearance !== undefined
            ? Boolean(patch.requireManualInspectionClearance)
            : prev.requireManualInspectionClearance,
        updatedAt: now,
      };

      state.securityConfig = next;
      state.securityAuditLogs.unshift({
        id: `SECAUD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        actorId: adminUser.id,
        actorName: adminUser.name,
        action: 'SECURITY_CONFIG_UPDATED',
        details: `Updated security thresholds: failedLogin=${next.failedLoginThreshold}, apiBurst=${next.abnormalApiBurstThreshold}, vibrationG=${next.vibrationThresholdG}g, autoRestrict=${next.autoRestrictControlsOnCritical}`,
        createdAt: now,
      });
      state.revision += 1;
      return { mutate: true, result: { success: true as const, config: structuredClone(next), revision: state.revision } };
    });

    eventHub.emitScopedEvent({
      eventType: 'machine_security_updated',
      revision: res.revision,
      summary: `Security monitor configuration updated by ${adminUser.name}`,
    });
    return { success: true, config: res.config };
  }

  public acknowledgeSecurityAlert(
    alertId: string,
    adminUser: AuthUser,
    note?: string
  ): { success: boolean; alert?: SecurityAlertRecord; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const alert = state.securityAlerts.find((a) => a.id === alertId);
      if (!alert) return { result: { success: false as const, error: 'Security alert not found.' } };
      if (alert.status === 'resolved') {
        return { result: { success: false as const, error: 'Alert is already resolved.' } };
      }

      alert.status = 'acknowledged';
      alert.acknowledgedAt = alert.acknowledgedAt || now;
      alert.acknowledgedBy = alert.acknowledgedBy || adminUser.name;

      if (note && note.trim()) {
        alert.investigationNotes.push({
          id: `NOTE-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          authorId: adminUser.id,
          authorName: adminUser.name,
          note: note.trim(),
          action: 'acknowledged',
          createdAt: now,
        });
      }

      state.securityAuditLogs.unshift({
        id: `SECAUD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        alertId: alert.id,
        machineId: alert.machineId,
        actorId: adminUser.id,
        actorName: adminUser.name,
        action: 'SECURITY_ALERT_ACKNOWLEDGED',
        details: `Acknowledged ${alert.id} on ${alert.machineId}${note ? ` — ${note.trim()}` : ''}`,
        createdAt: now,
      });

      state.revision += 1;
      return { mutate: true, result: { success: true as const, alert: structuredClone(alert), revision: state.revision } };
    });

    if (!res.success) return { success: false, error: res.error };
    this.emitSecurityAlertSse(res.alert, res.revision, 'security_alert_updated');
    return { success: true, alert: res.alert };
  }

  public assignSecurityAlert(
    alertId: string,
    assignee: { id: string; name: string },
    adminUser: AuthUser
  ): { success: boolean; alert?: SecurityAlertRecord; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const alert = state.securityAlerts.find((a) => a.id === alertId);
      if (!alert) return { result: { success: false as const, error: 'Security alert not found.' } };
      if (alert.status === 'resolved') {
        return { result: { success: false as const, error: 'Cannot reassign a resolved alert.' } };
      }

      alert.assignedToId = assignee.id;
      alert.assignedToName = assignee.name;
      if (alert.status === 'active' || alert.status === 'acknowledged') {
        alert.status = 'investigating';
        alert.acknowledgedAt = alert.acknowledgedAt || now;
        alert.acknowledgedBy = alert.acknowledgedBy || adminUser.name;
      }

      alert.investigationNotes.push({
        id: `NOTE-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        authorId: adminUser.id,
        authorName: adminUser.name,
        note: `Assigned investigation to ${assignee.name} (${assignee.id}).`,
        action: 'assigned',
        createdAt: now,
      });

      state.securityAuditLogs.unshift({
        id: `SECAUD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        alertId: alert.id,
        machineId: alert.machineId,
        actorId: adminUser.id,
        actorName: adminUser.name,
        action: 'SECURITY_ALERT_ASSIGNED',
        details: `Assigned ${alert.id} to ${assignee.name} (${assignee.id})`,
        createdAt: now,
      });

      if (assignee.id.startsWith('WRK')) {
        this.pushNotification(state, {
          recipientRole: 'worker',
          recipientId: assignee.id,
          type: 'alert',
          title: `🔍 Security Inspection Assigned: ${alert.machineId}`,
          message: `Admin assigned you to inspect ${alert.machineName} (${alert.machineLocation}) regarding ${alert.threatType.replace(/_/g, ' ')}.`,
          timestamp: now,
          read: false,
          linkId: alert.id,
        });
      }

      state.revision += 1;
      return { mutate: true, result: { success: true as const, alert: structuredClone(alert), revision: state.revision } };
    });

    if (!res.success) return { success: false, error: res.error };
    this.emitSecurityAlertSse(res.alert, res.revision, 'security_alert_updated');
    return { success: true, alert: res.alert };
  }

  public addSecurityInvestigationNote(
    alertId: string,
    note: string,
    adminUser: AuthUser
  ): { success: boolean; alert?: SecurityAlertRecord; error?: string } {
    if (!note || !note.trim()) {
      return { success: false, error: 'Investigation note cannot be empty.' };
    }
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const alert = state.securityAlerts.find((a) => a.id === alertId);
      if (!alert) return { result: { success: false as const, error: 'Security alert not found.' } };

      if (alert.status === 'active') {
        alert.status = 'investigating';
      }
      alert.investigationNotes.push({
        id: `NOTE-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        authorId: adminUser.id,
        authorName: adminUser.name,
        note: note.trim(),
        action: 'note_added',
        createdAt: now,
      });

      state.securityAuditLogs.unshift({
        id: `SECAUD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        alertId: alert.id,
        machineId: alert.machineId,
        actorId: adminUser.id,
        actorName: adminUser.name,
        action: 'SECURITY_NOTE_ADDED',
        details: `Note on ${alert.id}: ${note.trim()}`,
        createdAt: now,
      });

      state.revision += 1;
      return { mutate: true, result: { success: true as const, alert: structuredClone(alert), revision: state.revision } };
    });

    if (!res.success) return { success: false, error: res.error };
    this.emitSecurityAlertSse(res.alert, res.revision, 'security_alert_updated');
    return { success: true, alert: res.alert };
  }

  public resolveSecurityAlert(
    alertId: string,
    adminUser: AuthUser,
    resolutionNote?: string,
    clearInspectionFlag = false
  ): { success: boolean; alert?: SecurityAlertRecord; machine?: KioskRecord; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const alert = state.securityAlerts.find((a) => a.id === alertId);
      if (!alert) return { result: { success: false as const, error: 'Security alert not found.' } };

      alert.status = 'resolved';
      alert.resolvedAt = now;
      alert.resolvedBy = adminUser.name;
      alert.acknowledgedAt = alert.acknowledgedAt || now;
      alert.acknowledgedBy = alert.acknowledgedBy || adminUser.name;

      alert.investigationNotes.push({
        id: `NOTE-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        authorId: adminUser.id,
        authorName: adminUser.name,
        note: (resolutionNote && resolutionNote.trim()) || 'Marked resolved after Admin verification.',
        action: 'resolved',
        createdAt: now,
      });

      const kiosk = state.kiosks.find((k) => k.id === alert.machineId);
      if (kiosk) {
        if (clearInspectionFlag) {
          kiosk.requiresManualInspection = false;
          kiosk.remoteControlsRestricted = false;
        }
        this.recomputeKioskSecurityStateInTx(state, kiosk);
        alert.machineStatusSnapshot = kiosk.securityStatus;
      }

      for (const n of state.notifications) {
        if (n.recipientRole === 'admin' && n.linkId === alert.id) {
          n.read = true;
        }
      }

      state.securityAuditLogs.unshift({
        id: `SECAUD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        alertId: alert.id,
        machineId: alert.machineId,
        actorId: adminUser.id,
        actorName: adminUser.name,
        action: 'SECURITY_ALERT_RESOLVED',
        details: `Resolved ${alert.id} on ${alert.machineId}${clearInspectionFlag ? ' (+ cleared manual inspection lock)' : ''}${resolutionNote ? ` — ${resolutionNote.trim()}` : ''}`,
        createdAt: now,
      });

      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          alert: structuredClone(alert),
          machine: kiosk ? structuredClone(kiosk) : undefined,
          revision: state.revision,
        },
      };
    });

    if (!res.success) return { success: false, error: res.error };
    this.emitSecurityAlertSse(res.alert, res.revision, 'security_alert_updated');
    return { success: true, alert: res.alert, machine: res.machine };
  }

  public clearMachineInspection(
    machineId: string,
    adminUser: AuthUser,
    notes?: string
  ): { success: boolean; machine?: KioskRecord; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction((state) => {
      const kiosk = state.kiosks.find((k) => k.id === machineId);
      if (!kiosk) return { result: { success: false as const, error: 'Machine not found.' } };

      const unresolvedCritical = state.securityAlerts.filter(
        (a) => a.machineId === machineId && a.status !== 'resolved' && a.severity === 'critical'
      );
      if (unresolvedCritical.length > 0) {
        return {
          result: {
            success: false as const,
            error: `Cannot clear inspection lock while ${unresolvedCritical.length} critical alert(s) remain unresolved on ${machineId}. Resolve them first.`,
          },
        };
      }

      kiosk.requiresManualInspection = false;
      kiosk.remoteControlsRestricted = false;
      this.recomputeKioskSecurityStateInTx(state, kiosk);

      state.securityAuditLogs.unshift({
        id: `SECAUD-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        machineId: kiosk.id,
        actorId: adminUser.id,
        actorName: adminUser.name,
        action: 'MACHINE_INSPECTION_CLEARED',
        details: `Manual inspection cleared & remote controls restored for ${kiosk.id}${notes ? ` — ${notes.trim()}` : ''}`,
        createdAt: now,
      });

      state.revision += 1;
      return { mutate: true, result: { success: true as const, machine: structuredClone(kiosk), revision: state.revision } };
    });

    if (!res.success) return { success: false, error: res.error };
    eventHub.emitScopedEvent({
      eventType: 'machine_security_updated',
      revision: res.revision,
      recordId: machineId,
      summary: `Machine ${machineId} inspection cleared by ${adminUser.name}`,
    });
    return { success: true, machine: res.machine };
  }

  public getMachineDeviceSecret(machineId: string): string {
    const pepper = process.env.ECOLOOP_DEVICE_SECRET_PEPPER || 'ecoloop-device-hmac-v1-secret';
    return crypto
      .createHmac('sha256', pepper)
      .update(`machine:${machineId}`)
      .digest('hex');
  }

  public getMachineProvisioningInfo(machineId: string) {
    const kiosk = this.runTransaction((state) => ({
      result: structuredClone(state.kiosks.find((k) => k.id === machineId) || null),
    }));
    if (!kiosk) return null;
    const deviceSecret = this.getMachineDeviceSecret(machineId);
    return {
      machineId: kiosk.id,
      machineName: kiosk.name,
      location: kiosk.location,
      ward: kiosk.ward,
      firmwareVersion: kiosk.firmwareVersion || 'v2.4.1-gateway',
      sensorCapabilities: kiosk.sensorCapabilities || { ...DEFAULT_SENSOR_CAPABILITIES },
      authMethod: 'HMAC-SHA256 (x-ecoloop-device-signature) or Provisioned Device Secret (x-ecoloop-device-secret)',
      deviceSecret,
      telemetryEndpoint: `/api/machines/${kiosk.id}/telemetry`,
    };
  }

  public verifyMachineTelemetryAuth(
    machineId: string,
    headers: Record<string, string | string[] | undefined>,
    bodyPayload: unknown
  ): { authenticated: boolean; method?: string; reason?: string } {
    const expectedSecret = this.getMachineDeviceSecret(machineId);
    const rawSecretHeader = headers['x-ecoloop-device-secret'];
    const suppliedSecret = Array.isArray(rawSecretHeader) ? rawSecretHeader[0] : rawSecretHeader;

    if (typeof suppliedSecret === 'string' && suppliedSecret.length > 0) {
      const a = Buffer.from(suppliedSecret.trim());
      const b = Buffer.from(expectedSecret);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return { authenticated: true, method: 'device_secret' };
      }
      return { authenticated: false, reason: 'Invalid x-ecoloop-device-secret credential.' };
    }

    const rawSigHeader = headers['x-ecoloop-device-signature'];
    const suppliedSig = Array.isArray(rawSigHeader) ? rawSigHeader[0] : rawSigHeader;
    if (typeof suppliedSig === 'string' && suppliedSig.length > 0) {
      const rawJson = typeof bodyPayload === 'string' ? bodyPayload : JSON.stringify(bodyPayload || {});
      const expectedHex = crypto
        .createHmac('sha256', expectedSecret)
        .update(rawJson)
        .digest('hex');
      const normalized = suppliedSig.replace(/^sha256=/i, '').trim();
      const a = Buffer.from(normalized);
      const b = Buffer.from(expectedHex);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return { authenticated: true, method: 'hmac_sha256' };
      }
      return { authenticated: false, reason: 'Invalid HMAC-SHA256 x-ecoloop-device-signature.' };
    }

    return {
      authenticated: false,
      reason: 'Missing x-ecoloop-device-secret or x-ecoloop-device-signature header.',
    };
  }

  public ingestMachineTelemetry(params: {
    machineId: string;
    payload: {
      eventType?: string;
      enclosureOpen?: boolean;
      vibrationG?: number;
      impactDetected?: boolean;
      powerDisconnected?: boolean;
      relocationDetected?: boolean;
      sensorTamperDetected?: boolean;
      unusualShutdown?: boolean;
      firmwareVersion?: string;
      online?: boolean;
      binFillPct?: number;
      sensorCapabilities?: Partial<MachineSensorCapabilities>;
    };
    sourceIp: string;
  }): {
    success: boolean;
    statusCode: number;
    error?: string;
    code?: string;
    machine?: KioskRecord;
    triggeredAlerts?: SecurityAlertRecord[];
  } {
    const now = new Date().toISOString();
    const emitted: SecurityAlertRecord[] = [];

    const tx = this.runTransaction((state) => {
      const kiosk = state.kiosks.find((k) => k.id === params.machineId);
      if (!kiosk) {
        return {
          result: {
            success: false as const,
            statusCode: 404,
            error: `Machine ${params.machineId} not found.`,
          },
        };
      }

      // Allow authenticated controller handshake to register installed hardware sensors,
      // otherwise keep existing declared sensor capabilities honest.
      const caps: MachineSensorCapabilities = {
        ...DEFAULT_SENSOR_CAPABILITIES,
        ...(kiosk.sensorCapabilities || {}),
        ...(params.payload.sensorCapabilities || {}),
      };

      const missingSensors: string[] = [];
      if (params.payload.enclosureOpen && !caps.enclosureDoorSensor) {
        missingSensors.push('enclosureDoorSensor');
      }
      if (params.payload.vibrationG !== undefined && params.payload.vibrationG > 0 && !caps.vibrationSensor) {
        missingSensors.push('vibrationSensor');
      }
      if (params.payload.impactDetected && !caps.impactSensor) {
        missingSensors.push('impactSensor');
      }
      if (params.payload.powerDisconnected && !caps.powerMonitor) {
        missingSensors.push('powerMonitor');
      }
      if (params.payload.relocationDetected && !caps.vibrationSensor) {
        missingSensors.push('vibrationSensor');
      }

      if (missingSensors.length > 0) {
        return {
          result: {
            success: false as const,
            statusCode: 400,
            code: 'SENSOR_UNAVAILABLE',
            error: `Hardware telemetry rejected for ${kiosk.id}: required physical sensor(s) [${missingSensors.join(', ')}] are NOT connected/provisioned on this machine. Connect physical hardware or use Admin Simulation Test Mode instead.`,
          },
        };
      }

      if (params.payload.sensorCapabilities) {
        kiosk.sensorCapabilities = caps;
      }

      kiosk.lastActivityAt = now;
      kiosk.lastSync = 'Just now';
      if (params.payload.online !== undefined) kiosk.online = Boolean(params.payload.online);
      if (params.payload.binFillPct !== undefined) {
        kiosk.binFillPct = Math.max(0, Math.min(100, Number(params.payload.binFillPct)));
      }

      const expectedFirmware = kiosk.firmwareVersion || 'v2.4.1-gateway';
      if (
        params.payload.firmwareVersion &&
        params.payload.firmwareVersion.trim() &&
        params.payload.firmwareVersion.trim() !== expectedFirmware
      ) {
        const fwAlert = this.appendSecurityAlertInTx(state, {
          machineId: kiosk.id,
          threatType: 'firmware_mismatch',
          severity: 'critical',
          source: 'hardware_sensor',
          description: `Unexpected firmware change on ${kiosk.id}: expected '${expectedFirmware}', reported '${params.payload.firmwareVersion.trim()}'.`,
          evidenceLog: `endpoint=/api/machines/${kiosk.id}/telemetry | sourceIp=${params.sourceIp} | expectedFw=${expectedFirmware} | reportedFw=${params.payload.firmwareVersion.trim()}`,
        });
        emitted.push(fwAlert);
      }

      if (params.payload.enclosureOpen) {
        emitted.push(
          this.appendSecurityAlertInTx(state, {
            machineId: kiosk.id,
            threatType: 'enclosure_tamper',
            severity: 'critical',
            source: 'hardware_sensor',
            description: `Enclosure magnetic/reed sensor triggered unexpected door opening on ${kiosk.id} (${kiosk.location}).`,
            evidenceLog: `sensor=enclosureDoorSensor | state=OPEN | sourceIp=${params.sourceIp}`,
          })
        );
      }

      const vibThreshold = state.securityConfig.vibrationThresholdG || 2.5;
      if (
        typeof params.payload.vibrationG === 'number' &&
        params.payload.vibrationG >= vibThreshold
      ) {
        const isCriticalImpact = params.payload.vibrationG >= vibThreshold * 1.8;
        emitted.push(
          this.appendSecurityAlertInTx(state, {
            machineId: kiosk.id,
            threatType: isCriticalImpact ? 'physical_impact' : 'abnormal_vibration',
            severity: isCriticalImpact ? 'critical' : 'warning',
            source: 'hardware_sensor',
            description: `Accelerometer measured ${params.payload.vibrationG.toFixed(2)}g vibration (threshold ${vibThreshold}g) on ${kiosk.id}.`,
            evidenceLog: `sensor=vibrationSensor | measuredG=${params.payload.vibrationG.toFixed(2)}g | threshold=${vibThreshold}g | sourceIp=${params.sourceIp}`,
          })
        );
      }

      if (params.payload.impactDetected) {
        emitted.push(
          this.appendSecurityAlertInTx(state, {
            machineId: kiosk.id,
            threatType: 'physical_impact',
            severity: 'critical',
            source: 'hardware_sensor',
            description: `Shock/impact piezo detector reported physical damage event on ${kiosk.id}.`,
            evidenceLog: `sensor=impactSensor | impactDetected=true | sourceIp=${params.sourceIp}`,
          })
        );
      }

      if (params.payload.powerDisconnected) {
        kiosk.online = false;
        emitted.push(
          this.appendSecurityAlertInTx(state, {
            machineId: kiosk.id,
            threatType: 'power_disconnect',
            severity: 'critical',
            source: 'hardware_sensor',
            description: `Mains power monitor detected unexpected AC/DC disconnect on ${kiosk.id}.`,
            evidenceLog: `sensor=powerMonitor | acMains=LOST | sourceIp=${params.sourceIp}`,
          })
        );
      }

      if (params.payload.relocationDetected) {
        emitted.push(
          this.appendSecurityAlertInTx(state, {
            machineId: kiosk.id,
            threatType: 'unauthorized_relocation',
            severity: 'critical',
            source: 'hardware_sensor',
            description: `Tilt/accelerometer sensor reported unauthorized relocation movement of ${kiosk.id}.`,
            evidenceLog: `sensor=vibrationSensor | relocationDetected=true | sourceIp=${params.sourceIp}`,
          })
        );
      }

      if (params.payload.sensorTamperDetected) {
        emitted.push(
          this.appendSecurityAlertInTx(state, {
            machineId: kiosk.id,
            threatType: 'sensor_tamper',
            severity: 'critical',
            source: 'hardware_sensor',
            description: `Controller watchdog reported disconnected or shorted sensor harness on ${kiosk.id}.`,
            evidenceLog: `sensor=controllerLogs | loopContinuity=OPEN_FAULT | sourceIp=${params.sourceIp}`,
          })
        );
      }

      if (params.payload.unusualShutdown) {
        emitted.push(
          this.appendSecurityAlertInTx(state, {
            machineId: kiosk.id,
            threatType: 'unusual_shutdown',
            severity: 'warning',
            source: 'hardware_sensor',
            description: `Unexpected brownout / watchdog reboot recorded on ${kiosk.id}.`,
            evidenceLog: `sensor=powerMonitor | watchdogReset=true | sourceIp=${params.sourceIp}`,
          })
        );
      }

      this.recomputeKioskSecurityStateInTx(state, kiosk);
      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          statusCode: 200,
          machine: structuredClone(kiosk),
          triggeredAlerts: structuredClone(emitted),
          revision: state.revision,
        },
      };
    });

    if (!tx.success) {
      return {
        success: false,
        statusCode: tx.statusCode,
        code: (tx as { code?: string }).code,
        error: tx.error,
      };
    }

    for (const alert of tx.triggeredAlerts) {
      this.emitSecurityAlertSse(alert, tx.revision, 'security_alert_created');
    }
    return {
      success: true,
      statusCode: 200,
      machine: tx.machine,
      triggeredAlerts: tx.triggeredAlerts,
    };
  }

  public simulateSecurityEvent(params: {
    machineId: string;
    threatType: SecurityThreatCategory;
    adminUser: AuthUser;
    customNotes?: string;
  }): { success: boolean; alert?: SecurityAlertRecord; machine?: KioskRecord; error?: string } {
    if (!THREAT_CATALOG[params.threatType]) {
      return { success: false, error: `Unknown threatType '${params.threatType}'.` };
    }

    const res = this.runTransaction((state) => {
      const kiosk = state.kiosks.find((k) => k.id === params.machineId);
      if (!kiosk) return { result: { success: false as const, error: `Machine ${params.machineId} not found.` } };

      const meta = THREAT_CATALOG[params.threatType];
      const hwNote = meta.requiresHardware
        ? `Hardware sensor '${meta.requiredSensor || 'physical'}' is not physically attached; this is an Admin-initiated simulated readiness test.`
        : `Simulated digital security drill triggered by Admin.`;

      const alert = this.appendSecurityAlertInTx(state, {
        machineId: kiosk.id,
        threatType: params.threatType,
        severity: meta.defaultSeverity,
        source: 'simulated_test',
        isSimulated: true,
        description: `${meta.label} test drill on ${kiosk.id} (${kiosk.location}). ${hwNote}${params.customNotes ? ` Note: ${params.customNotes}` : ''}`,
        evidenceLog: `simulation=true | triggeredBy=${params.adminUser.id} (${params.adminUser.username}) | simulatedThreat=${params.threatType}`,
        actorId: params.adminUser.id,
        actorName: params.adminUser.name,
      });

      state.revision += 1;
      return {
        mutate: true,
        result: {
          success: true as const,
          alert: structuredClone(alert),
          machine: structuredClone(kiosk),
          revision: state.revision,
        },
      };
    });

    if (!res.success) return { success: false, error: res.error };
    this.emitSecurityAlertSse(res.alert, res.revision, 'security_alert_created');
    return { success: true, alert: res.alert, machine: res.machine };
  }

  // ==================== ADMIN RESET TO DEMO DEFAULTS ====================

  public resetToDemoDefaults(): void {
    const rev = this.runTransaction((state) => ({
      resetDemo: true,
      result: state.revision + 1,
    }));
    eventHub.emitScopedEvent({
      eventType: 'system_reset',
      revision: rev,
      publicLeaderboardRefresh: true,
      notifyWorkers: true,
      summary: 'System database reset to clean pilot defaults',
    });
  }
}

export const backendDb = new BackendDatabase();
