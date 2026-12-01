import { doc, onSnapshot } from 'firebase/firestore';
import {
  getFirebaseClientAuth,
  getFirestoreClient,
} from '../lib/firebaseClient';
import type {
  AiBagAnalysisResult,
  AppNotification,
  CertificateRecord,
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  DetectedItem,
  FlaggedBagRecord,
  KioskRecord,
  LeaderboardEntry,
  LeaderboardPeriod,
  PayoutRecord,
  PeriodLeaderboards,
  PickupStatus,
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
  SecurityMonitorConfig,
  SecurityThreatCategory,
  SyncEventPayload,
  SyncStateInfo,
  UserRole,
  WalletTransactionRecord,
  WasteMaterialCategory,
  WorkerProfile,
} from '../types';
import {
  computeLeaderboardForPeriod,
  DEFAULT_SCORING_CONFIG,
} from '../utils/leaderboardScoring';
import { DEFAULT_REWARD_CONFIG } from '../utils/recyclingPerformance';
import { DEFAULT_SECURITY_CONFIG } from '../utils/machineSecurity';
import { authService } from './auth';

export type { SyncStateInfo };

export function generateIdempotencyKey(prefix = 'idem'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

class AppStore {
  private residents: ResidentProfile[] = [];
  private workers: WorkerProfile[] = [];
  private complaints: Complaint[] = [];
  private pickups: PickupTask[] = [];
  private kiosks: KioskRecord[] = [];
  private flaggedBags: FlaggedBagRecord[] = [];
  private notifications: AppNotification[] = [];
  private pointsConfig: PointsRuleConfig[] = [];
  private verifications: RecyclingVerificationRecord[] = [];
  private certificates: CertificateRecord[] = [];
  private rewards: RedeemableReward[] = [];
  private redemptions: RewardRedemption[] = [];
  private payouts: PayoutRecord[] = [];
  private walletTransactions: WalletTransactionRecord[] = [];
  private recyclingBags: RecyclingBagRecord[] = [];
  private rewardConfig: RecyclingRewardConfig = DEFAULT_REWARD_CONFIG;
  private unlockedMilestonesByResident: Record<string, number[]> = {};
  private scoringConfig: ScoringConfig = DEFAULT_SCORING_CONFIG;
  private pointsTransactions: PointsTransactionRecord[] = [];
  private leaderboards: PeriodLeaderboards = { weekly: [], monthly: [], annual: [], all_time: [] };
  private securityAlerts: SecurityAlertRecord[] = [];
  private securityAuditLogs: SecurityAuditLogEntry[] = [];
  private securityConfig: SecurityMonitorConfig = DEFAULT_SECURITY_CONFIG;

  private listeners: (() => void)[] = [];
  private eventListeners: ((evt: SyncEventPayload) => void)[] = [];

  private revision = 0;
  private lastSyncAt: string | null = null;
  private sseConnected = false;
  private firestoreUnsub: (() => void) | null = null;
  private firestoreConnected = false;
  private eventSource: EventSource | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelayMs = 1000;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private syncInFlight: Promise<boolean> | null = null;
  private pendingResync = false;
  private lifecycleBound = false;
  private broadcastChannel: BroadcastChannel | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.bindLifecycleListeners();
      if (authService.getToken()) {
        this.startSync();
      }
      authService.subscribe((user) => {
        if (user) {
          this.startSync();
        } else {
          this.stopSync();
          this.clearState();
        }
      });
    }
  }

  private clearState(): void {
    this.residents = [];
    this.workers = [];
    this.complaints = [];
    this.pickups = [];
    this.kiosks = [];
    this.flaggedBags = [];
    this.notifications = [];
    this.pointsConfig = [];
    this.verifications = [];
    this.certificates = [];
    this.rewards = [];
    this.redemptions = [];
    this.payouts = [];
    this.walletTransactions = [];
    this.recyclingBags = [];
    this.rewardConfig = DEFAULT_REWARD_CONFIG;
    this.unlockedMilestonesByResident = {};
    this.scoringConfig = DEFAULT_SCORING_CONFIG;
    this.pointsTransactions = [];
    this.leaderboards = { weekly: [], monthly: [], annual: [], all_time: [] };
    this.securityAlerts = [];
    this.securityAuditLogs = [];
    this.securityConfig = DEFAULT_SECURITY_CONFIG;
    this.revision = 0;
    this.lastSyncAt = null;
    this.notify();
  }

  private bindLifecycleListeners(): void {
    if (this.lifecycleBound || typeof window === 'undefined') return;
    this.lifecycleBound = true;

    const triggerResync = () => {
      if (!authService.getToken()) return;
      this.syncWithBackend(true);
      if (!this.sseConnected) {
        this.connectSse();
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        triggerResync();
      }
    });

    window.addEventListener('focus', triggerResync);
    window.addEventListener('online', () => {
      this.reconnectDelayMs = 1000;
      triggerResync();
    });

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        this.broadcastChannel = new BroadcastChannel('ecoloop_sync_channel');
        this.broadcastChannel.onmessage = (msg) => {
          if (msg?.data?.type === 'DATA_MUTATED' && authService.getToken()) {
            this.syncWithBackend(true);
          } else if (msg?.data?.type === 'LOGOUT') {
            this.stopSync();
          }
        };
      }
    } catch {
      // BroadcastChannel unavailable
    }
  }

  private notifyCrossTab(type: 'DATA_MUTATED' | 'LOGOUT'): void {
    try {
      this.broadcastChannel?.postMessage({ type, timestamp: Date.now() });
    } catch {
      // Ignore
    }
  }

  public startSync(): void {
    if (typeof window === 'undefined' || !authService.getToken()) return;
    this.syncWithBackend(true);
    this.connectSse();
    this.connectFirestoreRealtime();

    if (!this.pollTimer) {
      // Reliable fallback polling: checks revision every 4s if SSE disconnected, or every 15s when SSE active
      let tick = 0;
      this.pollTimer = setInterval(() => {
        if (!authService.getToken()) return;
        tick++;
        const shouldCheck = !this.sseConnected || tick % 4 === 0;
        if (shouldCheck) {
          this.checkRevisionAndSync();
        }
      }, 4000);
    }
  }

  public stopSync(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.sseConnected = false;
    if (this.firestoreUnsub) {
      this.firestoreUnsub();
      this.firestoreUnsub = null;
    }
    this.firestoreConnected = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.notify();
  }

  private connectFirestoreRealtime(): void {
    if (this.firestoreUnsub || typeof window === 'undefined') return;
    const firestore = getFirestoreClient();
    const fbAuth = getFirebaseClientAuth();
    if (!firestore || !fbAuth?.currentUser) return;

    try {
      const metaRef = doc(firestore, 'config', 'system_meta');
      this.firestoreUnsub = onSnapshot(
        metaRef,
        (snap) => {
          this.firestoreConnected = true;
          const remoteRev = Number(snap.data()?.revision || 0);
          if (remoteRev > this.revision) {
            void this.syncWithBackend(true);
          }
          this.notify();
        },
        () => {
          this.firestoreConnected = false;
        }
      );
    } catch {
      this.firestoreConnected = false;
    }
  }

  private connectSse(): void {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    const token = authService.getToken();
    if (!token) return;

    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }

    try {
      const es = new EventSource(`/api/events/stream?token=${encodeURIComponent(token)}`);
      this.eventSource = es;

      es.addEventListener('connected', () => {
        this.sseConnected = true;
        this.reconnectDelayMs = 1000;
        this.notify();
      });

      es.addEventListener('sync', (rawEvent: MessageEvent) => {
        this.sseConnected = true;
        try {
          const payload = JSON.parse(rawEvent.data) as SyncEventPayload;
          this.eventListeners.forEach((cb) => cb(payload));
          if (!payload.revision || payload.revision > this.revision) {
            this.syncWithBackend(true);
          }
        } catch {
          this.syncWithBackend(true);
        }
      });

      es.onerror = () => {
        this.sseConnected = false;
        es.close();
        if (this.eventSource === es) {
          this.eventSource = null;
        }
        this.notify();

        if (!this.reconnectTimer && authService.getToken()) {
          const delay = this.reconnectDelayMs;
          this.reconnectDelayMs = Math.min(15000, this.reconnectDelayMs * 2);
          this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connectSse();
          }, delay);
        }
      };
    } catch {
      this.sseConnected = false;
    }
  }

  private async checkRevisionAndSync(): Promise<void> {
    const res = await this.apiRequest<{ success: boolean; revision: number }>('/api/sync/version');
    if (res.ok && res.data?.success && typeof res.data.revision === 'number' && res.data.revision > this.revision) {
      await this.syncWithBackend(true);
    }
  }

  private async apiRequest<T = any>(
    endpoint: string,
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' = 'GET',
    body?: any,
    extraHeaders?: Record<string, string>,
    retryOnAuth = true
  ): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
    if (typeof window === 'undefined') {
      return { ok: false, status: 0, data: null, error: 'Not in browser environment' };
    }

    const token = authService.getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(extraHeaders || {}),
    };

    try {
      const res = await fetch(endpoint, {
        method,
        headers,
        cache: 'no-store',
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      if (res.status === 401 && retryOnAuth) {
        const refreshed = await authService.refreshAccessToken();
        if (refreshed) {
          return this.apiRequest<T>(endpoint, method, body, extraHeaders, false);
        }
      }

      let parsed: any = null;
      try {
        parsed = await res.json();
      } catch {
        parsed = null;
      }

      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          data: parsed,
          error: parsed?.error || `Request failed with HTTP ${res.status}`,
        };
      }

      return { ok: true, status: res.status, data: parsed };
    } catch (err: any) {
      return {
        ok: false,
        status: 0,
        data: null,
        error: err?.message || 'Network connection error. Please check your internet and retry.',
      };
    }
  }

  public async syncWithBackend(force = false): Promise<boolean> {
    if (!authService.getToken()) return false;

    if (this.syncInFlight) {
      if (force) this.pendingResync = true;
      return this.syncInFlight;
    }

    this.syncInFlight = (async () => {
      try {
        const res = await this.apiRequest<{ success: boolean; data: any; revision?: number }>(
          '/api/bootstrap'
        );

        if (res.ok && res.data?.success && res.data.data) {
          const d = res.data.data;
          const serverRev = Number(d.revision ?? res.data.revision ?? 0);

          // Guard against stale responses overwriting newer state
          if (serverRev > 0 && serverRev < this.revision && !force) {
            return true;
          }

          this.revision = serverRev || this.revision;
          this.lastSyncAt = new Date().toISOString();

          if (Array.isArray(d.residents)) this.residents = d.residents;
          if (Array.isArray(d.workers)) this.workers = d.workers;
          if (Array.isArray(d.complaints)) this.complaints = d.complaints;
          if (Array.isArray(d.pickups)) this.pickups = d.pickups;
          if (Array.isArray(d.kiosks)) this.kiosks = d.kiosks;
          if (Array.isArray(d.flaggedBags)) this.flaggedBags = d.flaggedBags;
          if (Array.isArray(d.notifications)) this.notifications = d.notifications;
          if (Array.isArray(d.pointsConfig)) this.pointsConfig = d.pointsConfig;
          if (Array.isArray(d.verifications)) this.verifications = d.verifications;
          if (Array.isArray(d.certificates)) this.certificates = d.certificates;
          if (Array.isArray(d.rewards)) this.rewards = d.rewards;
          if (Array.isArray(d.redemptions)) this.redemptions = d.redemptions;
          if (Array.isArray(d.payouts)) this.payouts = d.payouts;
          if (Array.isArray(d.walletTransactions)) this.walletTransactions = d.walletTransactions;
          if (Array.isArray(d.recyclingBags)) this.recyclingBags = d.recyclingBags;
          if (d.rewardConfig) this.rewardConfig = d.rewardConfig;
          if (d.unlockedMilestonesByResident && typeof d.unlockedMilestonesByResident === 'object') {
            this.unlockedMilestonesByResident = d.unlockedMilestonesByResident;
          }
          if (d.scoringConfig) this.scoringConfig = d.scoringConfig;
          if (Array.isArray(d.pointsTransactions)) this.pointsTransactions = d.pointsTransactions;
          if (d.leaderboards && typeof d.leaderboards === 'object') {
            this.leaderboards = d.leaderboards;
          }
          if (Array.isArray(d.securityAlerts)) this.securityAlerts = d.securityAlerts;
          if (Array.isArray(d.securityAuditLogs)) this.securityAuditLogs = d.securityAuditLogs;
          if (d.securityConfig) this.securityConfig = d.securityConfig;

          this.notify();
          return true;
        }
        return false;
      } finally {
        this.syncInFlight = null;
        if (this.pendingResync) {
          this.pendingResync = false;
          setTimeout(() => this.syncWithBackend(false), 10);
        }
      }
    })();

    return this.syncInFlight;
  }

  public getSyncState(): SyncStateInfo {
    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    return {
      revision: this.revision,
      connected: isOnline && Boolean(this.lastSyncAt),
      lastSyncAt: this.lastSyncAt,
      mode: !isOnline
        ? 'offline'
        : this.sseConnected || this.firestoreConnected
        ? 'realtime'
        : 'polling',
    };
  }

  public subscribe(callback: () => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  public subscribeEvents(callback: (evt: SyncEventPayload) => void): () => void {
    this.eventListeners.push(callback);
    return () => {
      this.eventListeners = this.eventListeners.filter((cb) => cb !== callback);
    };
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb());
  }

  // ==================== READ ACCESSORS ====================

  public getComplaints(): Complaint[] {
    return [...this.complaints];
  }

  public getComplaintsForResident(residentId: string): Complaint[] {
    return this.complaints.filter((c) => c.residentId === residentId);
  }

  public getComplaintsForWorker(workerId: string): Complaint[] {
    return this.complaints.filter((c) => c.assignedWorkerId === workerId);
  }

  public getComplaintById(id: string): Complaint | undefined {
    return this.complaints.find((c) => c.id === id);
  }

  public getResidents(): ResidentProfile[] {
    return [...this.residents];
  }

  public getResidentById(id: string): ResidentProfile | undefined {
    return this.residents.find((r) => r.id === id);
  }

  public getWorkers(): WorkerProfile[] {
    return [...this.workers];
  }

  public getWorkerById(id: string): WorkerProfile | undefined {
    return this.workers.find((w) => w.id === id);
  }

  public getPickups(): PickupTask[] {
    return [...this.pickups];
  }

  public getKiosks(): KioskRecord[] {
    return [...this.kiosks];
  }

  public getFlaggedBags(): FlaggedBagRecord[] {
    return [...this.flaggedBags];
  }

  public getNotifications(role: UserRole, userId?: string): AppNotification[] {
    return this.notifications.filter((n) => {
      if (n.recipientRole !== role) return false;
      if (userId && n.recipientId && n.recipientId !== userId) return false;
      return true;
    });
  }

  public getPointsConfig(): PointsRuleConfig[] {
    return [...this.pointsConfig];
  }

  public getVerifications(residentId?: string): RecyclingVerificationRecord[] {
    if (residentId) {
      return this.verifications.filter((v) => v.residentId === residentId);
    }
    return [...this.verifications];
  }

  public getResidentCertificates(residentId: string): CertificateRecord[] {
    return this.certificates.filter((c) => c.recipientId === residentId);
  }

  public getAllCertificates(): CertificateRecord[] {
    return [...this.certificates];
  }

  public getRedeemableRewards(): RedeemableReward[] {
    return [...this.rewards];
  }

  public getRedemptions(residentId?: string): RewardRedemption[] {
    if (residentId) {
      return this.redemptions.filter((r) => r.residentId === residentId);
    }
    return [...this.redemptions];
  }

  public getPayouts(residentId?: string): PayoutRecord[] {
    if (residentId) {
      return this.payouts.filter((p) => p.residentId === residentId);
    }
    return [...this.payouts];
  }

  public getWalletTransactions(residentId?: string): WalletTransactionRecord[] {
    if (residentId) {
      return this.walletTransactions.filter((t) => t.residentId === residentId);
    }
    return [...this.walletTransactions];
  }

  public getRecyclingBags(residentId?: string): RecyclingBagRecord[] {
    const list = residentId
      ? this.recyclingBags.filter((b) => b.residentId === residentId)
      : [...this.recyclingBags];
    return [...list].sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  }

  public getRewardConfig(): RecyclingRewardConfig {
    return this.rewardConfig;
  }

  public getUnlockedMilestones(residentId: string): number[] {
    return [...(this.unlockedMilestonesByResident[residentId] || [])];
  }

  public getScoringConfig(): ScoringConfig {
    return this.scoringConfig;
  }

  public getPointsTransactions(residentId?: string): PointsTransactionRecord[] {
    const list = residentId
      ? this.pointsTransactions.filter((t) => t.residentId === residentId)
      : [...this.pointsTransactions];
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getSecurityAlerts(): SecurityAlertRecord[] {
    return [...this.securityAlerts].sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
  }

  public getSecurityAuditLogs(): SecurityAuditLogEntry[] {
    return [...this.securityAuditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public getSecurityConfig(): SecurityMonitorConfig {
    return this.securityConfig;
  }

  public getLeaderboard(period: LeaderboardPeriod, currentResidentId?: string): LeaderboardEntry[] {
    const serverList = this.leaderboards?.[period];
    if (Array.isArray(serverList) && serverList.length > 0) {
      return serverList.map((entry) => ({
        ...entry,
        isCurrentUser: currentResidentId ? entry.residentId === currentResidentId : entry.isCurrentUser,
      }));
    }

    if (this.residents.length === 0) return [];
    return computeLeaderboardForPeriod({
      residents: this.residents,
      bags: this.recyclingBags,
      pointsTransactions: this.pointsTransactions,
      period,
      config: this.scoringConfig,
      currentResidentId,
      maskPrivateFlats: true,
    });
  }

  // ==================== BACKEND-AUTHORITATIVE MUTATIONS ====================

  public async withdrawMoney(params: {
    residentId: string;
    amount: number;
    upiId: string;
    idempotencyKey: string;
  }): Promise<{
    success: boolean;
    deduplicated?: boolean;
    networkError?: boolean;
    newBalance?: number;
    reservedBalance?: number;
    payout?: PayoutRecord;
    transaction?: WalletTransactionRecord;
    error?: string;
  }> {
    const res = await this.apiRequest<{
      success: boolean;
      deduplicated?: boolean;
      newBalance?: number;
      reservedBalance?: number;
      payout?: PayoutRecord;
      transaction?: WalletTransactionRecord;
      error?: string;
    }>(
      '/api/payouts/withdraw',
      'POST',
      {
        residentId: params.residentId,
        amount: params.amount,
        upiId: params.upiId,
        idempotencyKey: params.idempotencyKey,
      },
      { 'Idempotency-Key': params.idempotencyKey }
    );

    if (!res.ok || !res.data?.success) {
      // Refresh state on conflict/error so UI shows actual server balance
      await this.syncWithBackend(true);
      return {
        success: false,
        networkError: res.status === 0,
        error: res.error || res.data?.error || 'Withdrawal failed.',
      };
    }

    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');

    return {
      success: true,
      deduplicated: res.data.deduplicated,
      newBalance: res.data.newBalance,
      reservedBalance: res.data.reservedBalance,
      payout: res.data.payout,
      transaction: res.data.transaction,
    };
  }

  public async adminTransitionWithdrawal(
    payoutId: string,
    action: 'approve' | 'process' | 'complete' | 'reject' | 'fail',
    reason?: string
  ): Promise<{ success: boolean; payout?: PayoutRecord; error?: string }> {
    const res = await this.apiRequest<{ success: boolean; payout?: PayoutRecord; error?: string }>(
      `/api/payouts/${encodeURIComponent(payoutId)}/${action}`,
      'POST',
      { reason }
    );

    if (!res.ok || !res.data?.success) {
      await this.syncWithBackend(true);
      return { success: false, error: res.error || 'Failed to update withdrawal status.' };
    }

    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, payout: res.data.payout };
  }

  public async adminAdjustWallet(params: {
    residentId: string;
    amountDelta: number;
    reason: string;
    idempotencyKey?: string;
  }): Promise<{ success: boolean; newBalance?: number; error?: string }> {
    const key = params.idempotencyKey || generateIdempotencyKey('adm_adj');
    const res = await this.apiRequest<{ success: boolean; newBalance?: number; error?: string }>(
      '/api/admin/wallet/adjust',
      'POST',
      { ...params, idempotencyKey: key },
      { 'Idempotency-Key': key }
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || 'Wallet adjustment failed.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, newBalance: res.data.newBalance };
  }

  public async updateResidentProfile(
    id: string,
    data: Partial<Omit<ResidentProfile, 'id'>>
  ): Promise<{ success: boolean; resident?: ResidentProfile; error?: string }> {
    const res = await this.apiRequest<{ success: boolean; resident?: ResidentProfile }>(
      `/api/residents/${encodeURIComponent(id)}`,
      'PATCH',
      data
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || 'Failed to update resident profile.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, resident: res.data.resident };
  }

  public async addResident(
    resident: Partial<ResidentProfile>
  ): Promise<{ success: boolean; resident?: ResidentProfile; error?: string }> {
    const res = await this.apiRequest<{ success: boolean; resident?: ResidentProfile }>(
      '/api/residents',
      'POST',
      resident
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || 'Failed to enroll resident.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, resident: res.data.resident };
  }

  public async addWorker(
    worker: Partial<WorkerProfile>
  ): Promise<{ success: boolean; worker?: WorkerProfile; error?: string }> {
    const res = await this.apiRequest<{ success: boolean; worker?: WorkerProfile }>(
      '/api/workers',
      'POST',
      worker
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || 'Failed to register worker.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, worker: res.data.worker };
  }

  public async createComplaint(data: {
    residentId: string;
    residentName: string;
    residentPhone: string;
    residentAddress: string;
    ward: string;
    category: ComplaintCategory;
    title: string;
    description: string;
    photoUrl?: string;
    priority: ComplaintPriority;
    idempotencyKey?: string;
  }): Promise<{ success: boolean; complaint?: Complaint; error?: string }> {
    const key = data.idempotencyKey || generateIdempotencyKey('cmp');
    const res = await this.apiRequest<{ success: boolean; complaint?: Complaint }>(
      '/api/complaints',
      'POST',
      { ...data, idempotencyKey: key },
      { 'Idempotency-Key': key }
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || 'Failed to submit complaint.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, complaint: res.data.complaint };
  }

  public async assignComplaint(
    complaintId: string,
    workerId: string,
    notes?: string,
    priority?: ComplaintPriority
  ): Promise<{ success: boolean; error?: string }> {
    const worker = this.workers.find((w) => w.id === workerId);
    const res = await this.apiRequest(`/api/complaints/${encodeURIComponent(complaintId)}`, 'PATCH', {
      assignedWorkerId: workerId,
      assignedWorkerName: worker?.name || workerId,
      status: 'in_progress',
      priority,
      workerNotes: notes,
      updateNote: `Assigned to ${worker?.name || workerId}.${notes ? ` Note: "${notes}"` : ''}`,
    });
    if (!res.ok) return { success: false, error: res.error };
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true };
  }

  public async updateComplaintStatus(
    complaintId: string,
    status: ComplaintStatus,
    workerNotes?: string,
    proofPhoto?: string,
    authorRole: UserRole = 'worker',
    authorName = 'Staff'
  ): Promise<{ success: boolean; error?: string }> {
    const res = await this.apiRequest(`/api/complaints/${encodeURIComponent(complaintId)}`, 'PATCH', {
      status,
      workerNotes,
      completionProofPhoto: proofPhoto,
      updateNote: `Status changed to ${status.replace('_', ' ').toUpperCase()}.${workerNotes ? ` Note: ${workerNotes}` : ''}`,
      updatedBy: authorName,
      authorRole,
    });
    if (!res.ok) return { success: false, error: res.error };
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true };
  }

  public async addComplaintComment(
    complaintId: string,
    authorRole: UserRole,
    authorName: string,
    message: string
  ): Promise<{ success: boolean; error?: string }> {
    const res = await this.apiRequest(`/api/complaints/${encodeURIComponent(complaintId)}`, 'PATCH', {
      updateNote: message,
      updatedBy: authorName,
      authorRole,
      commentOnly: true,
    });
    if (!res.ok) return { success: false, error: res.error };
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true };
  }

  public async updatePickupStatus(id: string, status: PickupStatus): Promise<void> {
    await this.apiRequest(`/api/pickups/${encodeURIComponent(id)}`, 'PATCH', { status });
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
  }

  public async updateKioskStatus(
    id: string,
    online: boolean,
    bagStockChange?: number,
    binFillPct?: number
  ): Promise<void> {
    await this.apiRequest(`/api/kiosks/${encodeURIComponent(id)}`, 'PATCH', {
      online,
      bagStockChange,
      binFillPct,
    });
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
  }

  public async dispatchWorkerToRefillKiosk(
    kioskId: string,
    workerId: string,
    adminNotes?: string
  ): Promise<{ success: boolean; complaintId?: string; error?: string }> {
    const res = await this.apiRequest<{ success: boolean; complaintId?: string; error?: string }>(
      `/api/kiosks/${encodeURIComponent(kioskId)}/refill-dispatch`,
      'POST',
      { workerId, adminNotes }
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || 'Failed to dispatch refill task.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, complaintId: res.data.complaintId };
  }

  public async reviewFlaggedBag(
    bagId: string,
    decision: 'approved_full' | 'confirmed_reduced' | 'rejected'
  ): Promise<void> {
    await this.apiRequest(`/api/flagged-bags/${encodeURIComponent(bagId)}/review`, 'PATCH', {
      decision,
    });
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
  }

  public async markNotificationAsRead(id: string): Promise<void> {
    await this.apiRequest(`/api/notifications/${encodeURIComponent(id)}/read`, 'PATCH');
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
  }

  public async markAllNotificationsRead(): Promise<void> {
    await this.apiRequest('/api/notifications/read-all', 'POST');
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
  }

  public async updateSinglePointRule(
    activity: RecyclingActivityType,
    pointsPerUnit: number
  ): Promise<void> {
    await this.apiRequest(`/api/points-config/${encodeURIComponent(activity)}`, 'PATCH', {
      pointsPerUnit,
    });
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
  }

  public async verifyContribution(params: {
    residentId: string;
    workerId: string;
    workerName: string;
    role: 'worker' | 'admin';
    activity: RecyclingActivityType;
    weightKg?: number;
    notes?: string;
    proofPhoto?: string;
  }): Promise<{
    success: boolean;
    record?: RecyclingVerificationRecord;
    pointsAwarded: number;
    error?: string;
  }> {
    const key = generateIdempotencyKey('verif');
    const res = await this.apiRequest<{
      success: boolean;
      record?: RecyclingVerificationRecord;
      pointsAwarded: number;
      error?: string;
    }>('/api/verifications', 'POST', { ...params, idempotencyKey: key }, { 'Idempotency-Key': key });
    if (!res.ok || !res.data?.success) {
      return { success: false, pointsAwarded: 0, error: res.error || 'Verification failed.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return {
      success: true,
      record: res.data.record,
      pointsAwarded: res.data.pointsAwarded,
    };
  }

  public async issueCertificate(data: {
    recipientId: string;
    periodType: 'monthly' | 'yearly' | 'special';
    title: string;
    description: string;
    period: string;
    verifiedBy: string;
    badgeType?: 'gold' | 'silver' | 'bronze' | 'green';
  }): Promise<{ success: boolean; certificate?: CertificateRecord; error?: string }> {
    const res = await this.apiRequest<{ success: boolean; certificate?: CertificateRecord }>(
      '/api/certificates',
      'POST',
      data
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || 'Failed to issue certificate.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, certificate: res.data.certificate };
  }

  public async redeemReward(
    residentId: string,
    rewardId: string
  ): Promise<{ success: boolean; redemption?: RewardRedemption; error?: string }> {
    const key = generateIdempotencyKey('rwd');
    const res = await this.apiRequest<{
      success: boolean;
      redemption?: RewardRedemption;
      error?: string;
    }>(
      '/api/redemptions',
      'POST',
      { residentId, rewardId, idempotencyKey: key },
      { 'Idempotency-Key': key }
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || 'Reward redemption failed.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, redemption: res.data.redemption };
  }

  public async analyzeBagPhoto(params: {
    imageData: string;
    mimeType?: string;
    bagColor: 'green' | 'blue';
    measuredWeightKg?: number | null;
  }): Promise<{
    success: boolean;
    analysis?: AiBagAnalysisResult;
    rewardConfig?: RecyclingRewardConfig;
    code?: string;
    error?: string;
  }> {
    const res = await this.apiRequest<{
      success: boolean;
      analysis?: AiBagAnalysisResult;
      rewardConfig?: RecyclingRewardConfig;
      code?: string;
      error?: string;
    }>('/api/ai/analyze-bag', 'POST', params);
    if (!res.ok || !res.data?.success) {
      return {
        success: false,
        code: res.data?.code,
        error: res.error || res.data?.error || 'AI bag analysis failed.',
      };
    }
    if (res.data.rewardConfig) {
      this.rewardConfig = res.data.rewardConfig;
      this.notify();
    }
    return {
      success: true,
      analysis: res.data.analysis,
      rewardConfig: res.data.rewardConfig,
    };
  }

  public async reclassifyBagAnalysis(params: {
    bagColor: 'green' | 'blue';
    measuredWeightKg?: number | null;
    detectedItems: DetectedItem[];
    imageMimeType?: string;
    modelUsed?: string;
    provider?: string;
  }): Promise<{ success: boolean; analysis?: AiBagAnalysisResult; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      analysis?: AiBagAnalysisResult;
      error?: string;
    }>('/api/ai/reclassify', 'POST', params);
    if (!res.ok || !res.data?.success) {
      return {
        success: false,
        error: res.error || res.data?.error || 'Failed to recalculate bag classification.',
      };
    }
    return { success: true, analysis: res.data.analysis };
  }

  public async submitRecyclingBag(params: {
    residentId: string;
    bagColor: 'green' | 'blue';
    wasteCategory: WasteMaterialCategory;
    submittedWeightKg: number;
    kioskName?: string;
    idempotencyKey?: string;
    aiAnalysisId?: string;
    aiEstimatedPurityPct?: number;
    aiConfidencePct?: number;
    aiDetectedItems?: DetectedItem[];
    aiModelUsed?: string;
    isWeightVerifiedByScale?: boolean;
    verificationNotes?: string;
    verificationPhoto?: string;
  }): Promise<{ success: boolean; bag?: RecyclingBagRecord; deduplicated?: boolean; error?: string }> {
    const key = params.idempotencyKey || generateIdempotencyKey('bag');
    const res = await this.apiRequest<{
      success: boolean;
      bag?: RecyclingBagRecord;
      deduplicated?: boolean;
      error?: string;
    }>(
      '/api/bags',
      'POST',
      { ...params, idempotencyKey: key },
      { 'Idempotency-Key': key }
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || res.data?.error || 'Failed to submit bag.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return {
      success: true,
      bag: res.data.bag,
      deduplicated: res.data.deduplicated,
    };
  }

  public async verifyRecyclingBag(
    bagId: string,
    params: {
      measuredWeightKg?: number;
      acceptedWeightKg?: number;
      rejectedWeightKg?: number;
      wasteCategory?: WasteMaterialCategory;
      notes?: string;
      verificationPhoto?: string;
      rejectBag?: boolean;
    }
  ): Promise<{ success: boolean; bag?: RecyclingBagRecord; newBalance?: number; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      bag?: RecyclingBagRecord;
      newBalance?: number;
      error?: string;
    }>(`/api/bags/${encodeURIComponent(bagId)}/verify`, 'POST', params);
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || res.data?.error || 'Bag verification failed.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return {
      success: true,
      bag: res.data.bag,
      newBalance: res.data.newBalance,
    };
  }

  public async updateRewardConfig(
    updates: Partial<RecyclingRewardConfig>
  ): Promise<{ success: boolean; config?: RecyclingRewardConfig; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      config?: RecyclingRewardConfig;
      error?: string;
    }>('/api/reward-config', 'PATCH', updates);
    if (!res.ok || !res.data?.success) {
      return {
        success: false,
        error: res.error || res.data?.error || 'Failed to update reward settings.',
      };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, config: res.data.config };
  }

  public async updateScoringConfig(
    updates: Partial<ScoringConfig>
  ): Promise<{ success: boolean; scoringConfig?: ScoringConfig; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      scoringConfig?: ScoringConfig;
      error?: string;
    }>('/api/scoring-config', 'PATCH', updates);
    if (!res.ok || !res.data?.success) {
      return {
        success: false,
        error: res.error || res.data?.error || 'Failed to update scoring rules.',
      };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, scoringConfig: res.data.scoringConfig };
  }

  public async adjustResidentPoints(params: {
    residentId: string;
    pointsDelta: number;
    reason: string;
    idempotencyKey?: string;
  }): Promise<{ success: boolean; transaction?: PointsTransactionRecord; error?: string }> {
    const key = params.idempotencyKey || generateIdempotencyKey('pts');
    const res = await this.apiRequest<{
      success: boolean;
      transaction?: PointsTransactionRecord;
      error?: string;
    }>(
      '/api/points/adjust',
      'POST',
      { ...params, idempotencyKey: key },
      { 'Idempotency-Key': key }
    );
    if (!res.ok || !res.data?.success) {
      return {
        success: false,
        error: res.error || res.data?.error || 'Failed to adjust resident points.',
      };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, transaction: res.data.transaction };
  }

  public async recalculatePointsAudit(params: {
    residentId?: string;
    reason: string;
  }): Promise<{ success: boolean; adjustedCount?: number; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      adjustedCount?: number;
      error?: string;
    }>('/api/points/recalculate', 'POST', params);
    if (!res.ok || !res.data?.success) {
      return {
        success: false,
        error: res.error || res.data?.error || 'Audited recalculation failed.',
      };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, adjustedCount: res.data.adjustedCount };
  }

  // ================= MACHINE SECURITY & TAMPER MONITORING (ADMIN ONLY) =================

  public async updateSecurityConfig(
    updates: Partial<SecurityMonitorConfig>
  ): Promise<{ success: boolean; config?: SecurityMonitorConfig; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      config?: SecurityMonitorConfig;
      error?: string;
    }>('/api/security/config', 'PATCH', updates);
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || res.data?.error || 'Failed to update security settings.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, config: res.data.config };
  }

  public async acknowledgeSecurityAlert(
    alertId: string,
    note?: string
  ): Promise<{ success: boolean; alert?: SecurityAlertRecord; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      alert?: SecurityAlertRecord;
      error?: string;
    }>(`/api/security/alerts/${encodeURIComponent(alertId)}/acknowledge`, 'POST', { note });
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || res.data?.error || 'Failed to acknowledge alert.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, alert: res.data.alert };
  }

  public async assignSecurityAlert(
    alertId: string,
    assigneeId: string,
    assigneeName: string
  ): Promise<{ success: boolean; alert?: SecurityAlertRecord; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      alert?: SecurityAlertRecord;
      error?: string;
    }>(`/api/security/alerts/${encodeURIComponent(alertId)}/assign`, 'POST', {
      assigneeId,
      assigneeName,
    });
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || res.data?.error || 'Failed to assign alert.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, alert: res.data.alert };
  }

  public async addSecurityInvestigationNote(
    alertId: string,
    note: string
  ): Promise<{ success: boolean; alert?: SecurityAlertRecord; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      alert?: SecurityAlertRecord;
      error?: string;
    }>(`/api/security/alerts/${encodeURIComponent(alertId)}/notes`, 'POST', { note });
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || res.data?.error || 'Failed to add note.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, alert: res.data.alert };
  }

  public async resolveSecurityAlert(
    alertId: string,
    resolutionNote?: string,
    clearInspectionFlag = false
  ): Promise<{ success: boolean; alert?: SecurityAlertRecord; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      alert?: SecurityAlertRecord;
      error?: string;
    }>(`/api/security/alerts/${encodeURIComponent(alertId)}/resolve`, 'POST', {
      resolutionNote,
      clearInspectionFlag,
    });
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || res.data?.error || 'Failed to resolve alert.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, alert: res.data.alert };
  }

  public async clearMachineInspection(
    machineId: string,
    notes?: string
  ): Promise<{ success: boolean; error?: string }> {
    const res = await this.apiRequest<{ success: boolean; error?: string }>(
      `/api/security/machines/${encodeURIComponent(machineId)}/clear-inspection`,
      'POST',
      { notes }
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || res.data?.error || 'Failed to clear machine inspection lock.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true };
  }

  public async simulateSecurityEvent(
    machineId: string,
    threatType: SecurityThreatCategory,
    customNotes?: string
  ): Promise<{ success: boolean; alert?: SecurityAlertRecord; error?: string }> {
    const res = await this.apiRequest<{
      success: boolean;
      alert?: SecurityAlertRecord;
      error?: string;
    }>('/api/security/simulate', 'POST', { machineId, threatType, customNotes });
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || res.data?.error || 'Failed to run simulation.' };
    }
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true, alert: res.data.alert };
  }

  public async getMachineProvisioningInfo(machineId: string): Promise<{
    success: boolean;
    provisioning?: any;
    error?: string;
  }> {
    const res = await this.apiRequest<{ success: boolean; provisioning?: any; error?: string }>(
      `/api/security/machines/${encodeURIComponent(machineId)}/provisioning`,
      'GET'
    );
    if (!res.ok || !res.data?.success) {
      return { success: false, error: res.error || res.data?.error || 'Failed to load machine credentials.' };
    }
    return { success: true, provisioning: res.data.provisioning };
  }

  public async resetToDefaults(): Promise<{ success: boolean; error?: string }> {
    const res = await this.apiRequest('/api/system/reset', 'POST');
    if (!res.ok) return { success: false, error: res.error };
    await this.syncWithBackend(true);
    this.notifyCrossTab('DATA_MUTATED');
    return { success: true };
  }
}

export const store = new AppStore();
