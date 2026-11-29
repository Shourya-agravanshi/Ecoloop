import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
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
  PayoutRecord,
  PickupTask,
  PointsRuleConfig,
  RecyclingActivityType,
  RecyclingVerificationRecord,
  RedeemableReward,
  ResidentProfile,
  RewardRedemption,
  UserRole,
  WalletTransactionRecord,
  WithdrawalStatus,
  WorkerProfile,
} from '../src/types';
import {
  ADMIN_FLAGGED_BAGS,
  ADMIN_KIOSKS,
  WORKER_INITIAL_PICKUPS,
} from '../src/data/mockData';
import {
  INITIAL_CERTIFICATES,
  INITIAL_COMPLAINTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PAYOUTS,
  INITIAL_POINTS_CONFIG,
  INITIAL_REDEMPTIONS,
  INITIAL_RESIDENTS,
  INITIAL_REWARDS,
  INITIAL_VERIFICATIONS,
  INITIAL_WORKERS,
} from '../src/data/seeds';
import { eventHub } from './events';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.resolve(__dirname, '../data');
const LEGACY_JSON_FILE = path.join(DEFAULT_DATA_DIR, 'db.json');

export const MAX_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_WINDOW_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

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
}

export interface SessionValidationResult {
  user: AuthUser;
  token: string;
  expiresAt: string;
}

function resolveDbFilePath(): string {
  if (process.env.ECOLOOP_DB_PATH) {
    const dir = path.dirname(process.env.ECOLOOP_DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return process.env.ECOLOOP_DB_PATH;
  }

  try {
    if (!fs.existsSync(DEFAULT_DATA_DIR)) {
      fs.mkdirSync(DEFAULT_DATA_DIR, { recursive: true });
    }
    const testProbe = path.join(DEFAULT_DATA_DIR, '.write_probe');
    fs.writeFileSync(testProbe, '1');
    fs.unlinkSync(testProbe);
    return path.join(DEFAULT_DATA_DIR, 'ecoloop.db');
  } catch {
    const fallbackDir = '/tmp/ecoloop-data';
    if (!fs.existsSync(fallbackDir)) fs.mkdirSync(fallbackDir, { recursive: true });
    console.warn(
      '[EcoLoop DB] Primary data directory is read-only; using ephemeral /tmp/ecoloop-data/ecoloop.db. Configure ECOLOOP_DB_PATH or a managed external DB for persistent production storage.'
    );
    return path.join(fallbackDir, 'ecoloop.db');
  }
}

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(plain: string, stored: string): boolean {
  if (!stored.includes(':')) {
    return plain === stored;
  }
  const [salt, expected] = stored.split(':');
  const actual = crypto.scryptSync(plain, salt, 32).toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

function sanitizeJson<T>(raw: any, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const VPA_REGEX = /^[a-zA-Z0-9.\-_]{2,64}@[a-zA-Z]{2,32}$/;

export class BackendDatabase {
  private db: DatabaseSync;
  public readonly dbFilePath: string;
  public readonly storageMode: string;

  constructor(customPath?: string) {
    this.dbFilePath = customPath || resolveDbFilePath();
    this.storageMode = this.dbFilePath.startsWith('/tmp') ? 'sqlite-tmp-fallback' : 'sqlite-persistent';
    this.db = new DatabaseSync(this.dbFilePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initializeSchema();
    this.seedIfEmpty();
  }

  public close(): void {
    this.db.close();
  }

  private runTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = fn();
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // Ignore rollback errors if not in transaction
      }
      throw err;
    }
  }

  private initializeSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sync_metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('resident', 'worker', 'admin')),
        name TEXT NOT NULL,
        email TEXT,
        phone TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        refresh_token TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('resident', 'worker', 'admin')),
        device_info TEXT,
        expires_at TEXT NOT NULL,
        refresh_expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        revoked_at TEXT,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

      CREATE TABLE IF NOT EXISTS login_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rate_key TEXT NOT NULL,
        attempted_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_login_attempts_key ON login_attempts(rate_key, attempted_at);

      CREATE TABLE IF NOT EXISTS residents (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        username TEXT NOT NULL UNIQUE,
        phone TEXT NOT NULL,
        email TEXT NOT NULL,
        address TEXT NOT NULL,
        ward TEXT NOT NULL,
        apartment TEXT NOT NULL,
        society TEXT NOT NULL,
        avatar_url TEXT,
        total_deposits INTEGER NOT NULL DEFAULT 0,
        clean_streak INTEGER NOT NULL DEFAULT 0,
        wallet_balance REAL NOT NULL DEFAULT 0 CHECK (wallet_balance >= 0),
        reserved_balance REAL NOT NULL DEFAULT 0 CHECK (reserved_balance >= 0),
        lifetime_earnings REAL NOT NULL DEFAULT 0 CHECK (lifetime_earnings >= 0),
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
        registered_date TEXT NOT NULL,
        points_weekly INTEGER NOT NULL DEFAULT 0,
        points_monthly INTEGER NOT NULL DEFAULT 0,
        points_annual INTEGER NOT NULL DEFAULT 0,
        points_all_time INTEGER NOT NULL DEFAULT 0,
        total_kg_recycled REAL NOT NULL DEFAULT 0,
        badges_json TEXT NOT NULL DEFAULT '[]',
        privacy_hide_flat INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS workers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        username TEXT NOT NULL UNIQUE,
        phone TEXT NOT NULL,
        email TEXT NOT NULL,
        role TEXT NOT NULL,
        zone TEXT NOT NULL,
        rating REAL NOT NULL DEFAULT 5.0,
        status TEXT NOT NULL DEFAULT 'active',
        assigned_tasks_count INTEGER NOT NULL DEFAULT 0,
        completed_tasks_count INTEGER NOT NULL DEFAULT 0,
        monthly_stipend REAL NOT NULL DEFAULT 6500,
        registered_date TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payouts (
        id TEXT PRIMARY KEY,
        resident_id TEXT NOT NULL,
        resident_name TEXT NOT NULL,
        amount REAL NOT NULL CHECK (amount > 0),
        upi_id TEXT NOT NULL,
        utr TEXT UNIQUE,
        auth_code TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'processing', 'approved', 'rejected', 'failed', 'completed')),
        idempotency_key TEXT UNIQUE,
        reviewed_by TEXT,
        reviewer_name TEXT,
        review_note TEXT,
        failure_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT,
        FOREIGN KEY (resident_id) REFERENCES residents(id)
      );
      CREATE INDEX IF NOT EXISTS idx_payouts_resident ON payouts(resident_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS wallet_transactions (
        id TEXT PRIMARY KEY,
        resident_id TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('withdrawal_reserve', 'withdrawal_complete', 'withdrawal_refund', 'deposit_credit', 'admin_adjustment')),
        amount REAL NOT NULL,
        previous_balance REAL NOT NULL,
        resulting_balance REAL NOT NULL CHECK (resulting_balance >= 0),
        status TEXT NOT NULL,
        reference_id TEXT,
        payment_ref TEXT,
        idempotency_key TEXT UNIQUE,
        actor_id TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (resident_id) REFERENCES residents(id)
      );
      CREATE INDEX IF NOT EXISTS idx_wallet_tx_resident ON wallet_transactions(resident_id, created_at DESC);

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

      CREATE TABLE IF NOT EXISTS complaints (
        id TEXT PRIMARY KEY,
        resident_id TEXT NOT NULL,
        resident_name TEXT NOT NULL,
        resident_phone TEXT NOT NULL,
        resident_address TEXT NOT NULL,
        ward TEXT NOT NULL,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        photo_url TEXT,
        priority TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        assigned_worker_id TEXT,
        assigned_worker_name TEXT,
        assigned_at TEXT,
        worker_notes TEXT,
        completion_proof_photo TEXT,
        updates_json TEXT NOT NULL DEFAULT '[]',
        idempotency_key TEXT UNIQUE
      );

      CREATE TABLE IF NOT EXISTS pickups (
        id TEXT PRIMARY KEY,
        household TEXT NOT NULL,
        address TEXT NOT NULL,
        ward TEXT NOT NULL,
        green_bags INTEGER NOT NULL,
        blue_bags INTEGER NOT NULL,
        est_weight_kg REAL NOT NULL,
        commission_inr REAL NOT NULL DEFAULT 0,
        time_slot TEXT NOT NULL,
        status TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS kiosks (
        id TEXT PRIMARY KEY,
        location TEXT NOT NULL,
        ward TEXT NOT NULL,
        green_bag_stock INTEGER NOT NULL,
        blue_bag_stock INTEGER NOT NULL,
        bin_fill_pct INTEGER NOT NULL,
        online INTEGER NOT NULL DEFAULT 1,
        last_sync TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS flagged_bags (
        id TEXT PRIMARY KEY,
        bag_code TEXT NOT NULL,
        resident_name TEXT NOT NULL,
        kiosk_id TEXT NOT NULL,
        bag_color TEXT NOT NULL,
        weight_kg REAL NOT NULL,
        ai_purity_pct INTEGER NOT NULL,
        reason_en TEXT NOT NULL,
        reason_hi TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        review_status TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        recipient_role TEXT NOT NULL,
        recipient_id TEXT,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        read INTEGER NOT NULL DEFAULT 0,
        type TEXT NOT NULL,
        link_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_role, recipient_id, timestamp DESC);

      CREATE TABLE IF NOT EXISTS points_config (
        activity TEXT PRIMARY KEY,
        label_en TEXT NOT NULL,
        label_hi TEXT NOT NULL,
        unit TEXT NOT NULL,
        points_per_unit INTEGER NOT NULL,
        description TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS verifications (
        id TEXT PRIMARY KEY,
        resident_id TEXT NOT NULL,
        resident_name TEXT NOT NULL,
        society TEXT NOT NULL,
        flat_number TEXT NOT NULL,
        verified_by_worker_id TEXT NOT NULL,
        verified_by_worker_name TEXT NOT NULL,
        verified_by_role TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        activity TEXT NOT NULL,
        weight_kg REAL,
        points_awarded INTEGER NOT NULL,
        notes TEXT,
        proof_photo TEXT,
        idempotency_key TEXT UNIQUE
      );

      CREATE TABLE IF NOT EXISTS certificates (
        id TEXT PRIMARY KEY,
        recipient_id TEXT NOT NULL,
        recipient_name TEXT NOT NULL,
        society TEXT NOT NULL,
        period_type TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        period TEXT NOT NULL,
        issued_date TEXT NOT NULL,
        verified_by TEXT NOT NULL,
        total_kg_recycled REAL NOT NULL,
        total_points_earned INTEGER NOT NULL,
        certificate_number TEXT NOT NULL,
        badge_type TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rewards (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT NOT NULL,
        points_cost INTEGER NOT NULL,
        inr_value REAL NOT NULL,
        icon_name TEXT NOT NULL,
        available_stock INTEGER NOT NULL CHECK (available_stock >= 0),
        sponsored_by TEXT
      );

      CREATE TABLE IF NOT EXISTS redemptions (
        id TEXT PRIMARY KEY,
        resident_id TEXT NOT NULL,
        resident_name TEXT NOT NULL,
        reward_id TEXT NOT NULL,
        reward_title TEXT NOT NULL,
        points_spent INTEGER NOT NULL,
        redemption_code TEXT NOT NULL,
        status TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        idempotency_key TEXT UNIQUE
      );
    `);
  }

  private getOrBumpRevision(bump = false): number {
    const row = this.db.prepare(`SELECT value FROM sync_metadata WHERE key = 'revision'`).get() as
      | { value: string }
      | undefined;
    const current = row ? Number(row.value) : 1;
    if (!bump) {
      if (!row) {
        this.db.prepare(`INSERT OR IGNORE INTO sync_metadata (key, value) VALUES ('revision', '1')`).run();
      }
      return current;
    }
    const next = current + 1;
    this.db
      .prepare(
        `INSERT INTO sync_metadata (key, value) VALUES ('revision', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(String(next));
    return next;
  }

  public getRevision(): number {
    return this.getOrBumpRevision(false);
  }

  private seedIfEmpty(): void {
    const migration = this.db.prepare(`SELECT version FROM schema_migrations WHERE version = 1`).get();
    if (migration) return;

    const now = new Date().toISOString();
    let legacyData: any = null;
    try {
      if (fs.existsSync(LEGACY_JSON_FILE)) {
        legacyData = JSON.parse(fs.readFileSync(LEGACY_JSON_FILE, 'utf-8'));
      }
    } catch {
      legacyData = null;
    }

    const residentsSeed: ResidentProfile[] =
      legacyData?.residents?.length ? legacyData.residents : INITIAL_RESIDENTS;
    const workersSeed: WorkerProfile[] =
      legacyData?.workers?.length ? legacyData.workers : INITIAL_WORKERS;
    const complaintsSeed: Complaint[] =
      legacyData?.complaints?.length ? legacyData.complaints : INITIAL_COMPLAINTS;
    const pickupsSeed: PickupTask[] =
      legacyData?.pickups?.length ? legacyData.pickups : WORKER_INITIAL_PICKUPS;
    const kiosksSeed: KioskRecord[] =
      legacyData?.kiosks?.length ? legacyData.kiosks : ADMIN_KIOSKS;
    const flaggedBagsSeed: FlaggedBagRecord[] =
      legacyData?.flaggedBags?.length ? legacyData.flaggedBags : ADMIN_FLAGGED_BAGS;
    const notificationsSeed: AppNotification[] =
      legacyData?.notifications?.length ? legacyData.notifications : INITIAL_NOTIFICATIONS;
    const pointsSeed: PointsRuleConfig[] =
      legacyData?.pointsConfig?.length ? legacyData.pointsConfig : INITIAL_POINTS_CONFIG;
    const verifsSeed: RecyclingVerificationRecord[] =
      legacyData?.verifications?.length ? legacyData.verifications : INITIAL_VERIFICATIONS;
    const certsSeed: CertificateRecord[] =
      legacyData?.certificates?.length ? legacyData.certificates : INITIAL_CERTIFICATES;
    const rewardsSeed: RedeemableReward[] =
      legacyData?.rewards?.length ? legacyData.rewards : INITIAL_REWARDS;
    const redemptionsSeed: RewardRedemption[] =
      legacyData?.redemptions?.length ? legacyData.redemptions : INITIAL_REDEMPTIONS;
    const payoutsSeed: PayoutRecord[] =
      legacyData?.payouts?.length ? legacyData.payouts : INITIAL_PAYOUTS;

    this.runTransaction(() => {
      this.db.prepare(`INSERT OR IGNORE INTO sync_metadata (key, value) VALUES ('revision', '1')`).run();

      // Default password hash for pilot demo accounts
      const demoPassHash = hashPassword('password');

      // Seed Admin user
      this.db
        .prepare(
          `INSERT OR IGNORE INTO users (id, username, password_hash, role, name, email, phone, status, created_at, updated_at)
           VALUES (?, ?, ?, 'admin', ?, ?, ?, 'active', ?, ?)`
        )
        .run(
          'ADM-001',
          'admin',
          demoPassHash,
          'Municipal Administrator',
          'admin.east@ecoloop.gov.in',
          '+91 80 2559 1000',
          now,
          now
        );

      const insertRes = this.db.prepare(`
        INSERT OR IGNORE INTO residents (
          id, name, username, phone, email, address, ward, apartment, society, avatar_url,
          total_deposits, clean_streak, wallet_balance, reserved_balance, lifetime_earnings,
          status, registered_date, points_weekly, points_monthly, points_annual, points_all_time,
          total_kg_recycled, badges_json, privacy_hide_flat, version, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `);

      const insertUser = this.db.prepare(`
        INSERT OR IGNORE INTO users (id, username, password_hash, role, name, email, phone, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
      `);

      for (const r of residentsSeed) {
        const cleanUser = (r.username || r.id).trim().toLowerCase();
        insertRes.run(
          r.id,
          r.name,
          cleanUser,
          r.phone || '+91 90000 00000',
          r.email || `${cleanUser}@resident.ecoloop.in`,
          r.address || 'Indiranagar, Bengaluru',
          r.ward || 'Ward 14 (Indiranagar)',
          r.apartment || 'Unit 101',
          r.society || 'Green Glen Apartments',
          r.avatarUrl || null,
          r.totalDeposits ?? 0,
          r.cleanStreak ?? 0,
          Math.max(0, Number(r.walletBalance ?? 0)),
          Math.max(0, Number(r.reservedBalance ?? 0)),
          Math.max(0, Number(r.lifetimeEarnings ?? 0)),
          r.status || 'active',
          r.registeredDate || 'Today',
          r.pointsWeekly ?? 0,
          r.pointsMonthly ?? 0,
          r.pointsAnnual ?? 0,
          r.pointsAllTime ?? 0,
          r.totalKgRecycled ?? 0,
          JSON.stringify(r.badges || []),
          r.privacyHideFlat ? 1 : 0,
          now
        );
        insertUser.run(
          r.id,
          cleanUser,
          demoPassHash,
          'resident',
          r.name,
          r.email || `${cleanUser}@resident.ecoloop.in`,
          r.phone || '+91 90000 00000',
          now,
          now
        );
      }

      const insertWorker = this.db.prepare(`
        INSERT OR IGNORE INTO workers (
          id, name, username, phone, email, role, zone, rating, status,
          assigned_tasks_count, completed_tasks_count, monthly_stipend, registered_date, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const w of workersSeed) {
        const cleanUser = (w.username || w.id).trim().toLowerCase();
        insertWorker.run(
          w.id,
          w.name,
          cleanUser,
          w.phone,
          w.email,
          w.role,
          w.zone,
          w.rating ?? 4.8,
          w.status || 'active',
          w.assignedTasksCount ?? 0,
          w.completedTasksCount ?? 0,
          w.monthlyStipend ?? 6500,
          w.registeredDate || 'Today',
          now
        );
        insertUser.run(w.id, cleanUser, demoPassHash, 'worker', w.name, w.email, w.phone, now, now);
      }

      const insertComp = this.db.prepare(`
        INSERT OR IGNORE INTO complaints (
          id, resident_id, resident_name, resident_phone, resident_address, ward, category,
          title, description, photo_url, priority, status, created_at, updated_at,
          assigned_worker_id, assigned_worker_name, assigned_at, worker_notes, completion_proof_photo, updates_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const c of complaintsSeed) {
        insertComp.run(
          c.id,
          c.residentId,
          c.residentName,
          c.residentPhone,
          c.residentAddress,
          c.ward,
          c.category,
          c.title,
          c.description,
          c.photoUrl || null,
          c.priority,
          c.status,
          c.createdAt,
          c.updatedAt,
          c.assignedWorkerId || null,
          c.assignedWorkerName || null,
          c.assignedAt || null,
          c.workerNotes || null,
          c.completionProofPhoto || null,
          JSON.stringify(c.updates || [])
        );
      }

      const insertPickup = this.db.prepare(`
        INSERT OR IGNORE INTO pickups (id, household, address, ward, green_bags, blue_bags, est_weight_kg, commission_inr, time_slot, status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const p of pickupsSeed) {
        insertPickup.run(
          p.id,
          p.household,
          p.address,
          p.ward,
          p.greenBags,
          p.blueBags,
          p.estWeightKg,
          p.commissionInr ?? 0,
          p.timeSlot,
          p.status,
          now
        );
      }

      const insertKiosk = this.db.prepare(`
        INSERT OR IGNORE INTO kiosks (id, location, ward, green_bag_stock, blue_bag_stock, bin_fill_pct, online, last_sync, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const k of kiosksSeed) {
        insertKiosk.run(
          k.id,
          k.location,
          k.ward,
          k.greenBagStock,
          k.blueBagStock,
          k.binFillPct,
          k.online ? 1 : 0,
          k.lastSync,
          now
        );
      }

      const insertFlagged = this.db.prepare(`
        INSERT OR IGNORE INTO flagged_bags (id, bag_code, resident_name, kiosk_id, bag_color, weight_kg, ai_purity_pct, reason_en, reason_hi, timestamp, review_status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const b of flaggedBagsSeed) {
        insertFlagged.run(
          b.id,
          b.bagCode,
          b.residentName,
          b.kioskId,
          b.bagColor,
          b.weightKg,
          b.aiPurityPct,
          b.reasonEn,
          b.reasonHi,
          b.timestamp,
          b.reviewStatus,
          now
        );
      }

      const insertNotif = this.db.prepare(`
        INSERT OR IGNORE INTO notifications (id, recipient_role, recipient_id, title, message, timestamp, read, type, link_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const n of notificationsSeed) {
        insertNotif.run(
          n.id,
          n.recipientRole,
          n.recipientId || null,
          n.title,
          n.message,
          n.timestamp,
          n.read ? 1 : 0,
          n.type,
          n.linkId || null
        );
      }

      const insertPoint = this.db.prepare(`
        INSERT OR IGNORE INTO points_config (activity, label_en, label_hi, unit, points_per_unit, description, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const cfg of pointsSeed) {
        insertPoint.run(cfg.activity, cfg.labelEn, cfg.labelHi, cfg.unit, cfg.pointsPerUnit, cfg.description, now);
      }

      const insertVerif = this.db.prepare(`
        INSERT OR IGNORE INTO verifications (
          id, resident_id, resident_name, society, flat_number, verified_by_worker_id,
          verified_by_worker_name, verified_by_role, timestamp, activity, weight_kg, points_awarded, notes, proof_photo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const v of verifsSeed) {
        insertVerif.run(
          v.id,
          v.residentId,
          v.residentName,
          v.society,
          v.flatNumber,
          v.verifiedByWorkerId,
          v.verifiedByWorkerName,
          v.verifiedByRole,
          v.timestamp,
          v.activity,
          v.weightKg ?? null,
          v.pointsAwarded,
          v.notes || null,
          v.proofPhoto || null
        );
      }

      const insertCert = this.db.prepare(`
        INSERT OR IGNORE INTO certificates (
          id, recipient_id, recipient_name, society, period_type, title, description,
          period, issued_date, verified_by, total_kg_recycled, total_points_earned, certificate_number, badge_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const c of certsSeed) {
        insertCert.run(
          c.id,
          c.recipientId,
          c.recipientName,
          c.society,
          c.periodType,
          c.title,
          c.description,
          c.period,
          c.issuedDate,
          c.verifiedBy,
          c.totalKgRecycled,
          c.totalPointsEarned,
          c.certificateNumber,
          c.badgeType
        );
      }

      const insertReward = this.db.prepare(`
        INSERT OR IGNORE INTO rewards (id, title, category, description, points_cost, inr_value, icon_name, available_stock, sponsored_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const rw of rewardsSeed) {
        insertReward.run(
          rw.id,
          rw.title,
          rw.category,
          rw.description,
          rw.pointsCost,
          rw.inrValue,
          rw.iconName,
          rw.availableStock,
          rw.sponsoredBy || null
        );
      }

      const insertRedemption = this.db.prepare(`
        INSERT OR IGNORE INTO redemptions (id, resident_id, resident_name, reward_id, reward_title, points_spent, redemption_code, status, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const rd of redemptionsSeed) {
        insertRedemption.run(
          rd.id,
          rd.residentId,
          rd.residentName,
          rd.rewardId,
          rd.rewardTitle,
          rd.pointsSpent,
          rd.redemptionCode,
          rd.status,
          rd.timestamp
        );
      }

      const insertPayout = this.db.prepare(`
        INSERT OR IGNORE INTO payouts (
          id, resident_id, resident_name, amount, upi_id, utr, auth_code, status,
          created_at, updated_at, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertTx = this.db.prepare(`
        INSERT OR IGNORE INTO wallet_transactions (
          id, resident_id, type, amount, previous_balance, resulting_balance, status,
          reference_id, payment_ref, actor_id, actor_role, reason, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const pay of payoutsSeed) {
        const resRow = this.db.prepare(`SELECT wallet_balance FROM residents WHERE id = ?`).get(pay.residentId) as
          | { wallet_balance: number }
          | undefined;
        if (!resRow) continue;
        const ts = pay.timestamp || now;
        insertPayout.run(
          pay.id,
          pay.residentId,
          pay.residentName,
          pay.amount,
          pay.upiId,
          pay.utr,
          pay.authCode,
          pay.status || 'completed',
          pay.createdAt || ts,
          pay.updatedAt || ts,
          pay.status === 'completed' ? (pay.completedAt || ts) : null
        );
        insertTx.run(
          `TXN-SEED-${pay.id}`,
          pay.residentId,
          'withdrawal_complete',
          pay.amount,
          Number((resRow.wallet_balance + pay.amount).toFixed(2)),
          resRow.wallet_balance,
          pay.status || 'completed',
          pay.id,
          pay.utr,
          pay.residentId,
          'resident',
          `Settled UPI withdrawal to ${pay.upiId}`,
          ts,
          ts
        );
      }

      this.db
        .prepare(`INSERT INTO schema_migrations (version, applied_at) VALUES (1, ?)`)
        .run(now);
    });
  }

  // ==================== AUTHENTICATION & SESSIONS ====================

  public getRateLimitStatus(rateKey: string): {
    isLocked: boolean;
    attemptsLeft: number;
    remainingSeconds: number;
  } {
    const cutoff = Date.now() - LOCKOUT_WINDOW_MS;
    this.db.prepare(`DELETE FROM login_attempts WHERE attempted_at < ?`).run(cutoff);
    const rows = this.db
      .prepare(`SELECT attempted_at FROM login_attempts WHERE rate_key = ? ORDER BY attempted_at ASC`)
      .all(rateKey) as { attempted_at: number }[];

    if (rows.length >= MAX_LOGIN_ATTEMPTS) {
      const oldest = rows[0].attempted_at;
      const unlockAt = oldest + LOCKOUT_WINDOW_MS;
      const remainingSeconds = Math.max(0, Math.ceil((unlockAt - Date.now()) / 1000));
      if (remainingSeconds > 0) {
        return { isLocked: true, attemptsLeft: 0, remainingSeconds };
      }
    }
    return {
      isLocked: false,
      attemptsLeft: Math.max(0, MAX_LOGIN_ATTEMPTS - rows.length),
      remainingSeconds: 0,
    };
  }

  private recordFailedAttempt(rateKey: string): {
    isLocked: boolean;
    attemptsLeft: number;
    remainingSeconds: number;
  } {
    this.db
      .prepare(`INSERT INTO login_attempts (rate_key, attempted_at) VALUES (?, ?)`)
      .run(rateKey, Date.now());
    return this.getRateLimitStatus(rateKey);
  }

  private clearFailedAttempts(rateKey: string): void {
    this.db.prepare(`DELETE FROM login_attempts WHERE rate_key = ?`).run(rateKey);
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
    const currentLimit = this.getRateLimitStatus(key);
    if (currentLimit.isLocked) {
      const m = Math.floor(currentLimit.remainingSeconds / 60);
      const s = currentLimit.remainingSeconds % 60;
      return {
        success: false,
        isLocked: true,
        attemptsLeft: 0,
        remainingSeconds: currentLimit.remainingSeconds,
        error: `Too many failed login attempts (maximum 5 tries allowed in 10 minutes). Access is temporarily locked. Please try again in ${m > 0 ? `${m}m ${s}s` : `${s}s`}.`,
      };
    }

    const cleanUsername = params.username.trim().toLowerCase();
    const cleanPassword = params.password.trim();

    // Alias 'resident' -> 'user'
    const normalizedLookup = cleanUsername === 'resident' ? 'user' : cleanUsername;

    const userRow = this.db
      .prepare(
        `SELECT * FROM users WHERE lower(username) = ? OR lower(id) = ? LIMIT 1`
      )
      .get(normalizedLookup, normalizedLookup) as any;

    if (!userRow) {
      const updated = this.recordFailedAttempt(key);
      return {
        success: false,
        isLocked: updated.isLocked,
        attemptsLeft: updated.attemptsLeft,
        remainingSeconds: updated.remainingSeconds,
        error: `Invalid username or password. ${
          updated.isLocked
            ? 'Maximum 5 attempts reached. Locked for 10 minutes.'
            : `${updated.attemptsLeft} attempt${updated.attemptsLeft === 1 ? '' : 's'} remaining before temporary lockout.`
        }`,
      };
    }

    if (!verifyPassword(cleanPassword, userRow.password_hash)) {
      const updated = this.recordFailedAttempt(key);
      return {
        success: false,
        isLocked: updated.isLocked,
        attemptsLeft: updated.attemptsLeft,
        remainingSeconds: updated.remainingSeconds,
        error: `Incorrect password. ${
          updated.isLocked
            ? 'Maximum 5 attempts reached. Locked for 10 minutes.'
            : `${updated.attemptsLeft} attempt${updated.attemptsLeft === 1 ? '' : 's'} remaining before temporary lockout.`
        }`,
      };
    }

    if (params.expectedRole && userRow.role !== params.expectedRole) {
      const updated = this.recordFailedAttempt(key);
      return {
        success: false,
        isLocked: updated.isLocked,
        attemptsLeft: updated.attemptsLeft,
        remainingSeconds: updated.remainingSeconds,
        error: `Access Denied: Account '${cleanUsername}' is registered as a ${userRow.role}, not ${params.expectedRole}.`,
      };
    }

    this.clearFailedAttempts(key);

    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + SESSION_TTL_MS).toISOString();
    const refreshExpiresAt = new Date(now + REFRESH_TTL_MS).toISOString();
    const token = `ecoloop_${userRow.role}_${crypto.randomUUID().replace(/-/g, '')}`;
    const refreshToken = `ecolref_${crypto.randomUUID().replace(/-/g, '')}`;

    this.db
      .prepare(
        `INSERT INTO sessions (token, refresh_token, user_id, role, device_info, expires_at, refresh_expires_at, created_at, last_seen_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        token,
        refreshToken,
        userRow.id,
        userRow.role,
        params.deviceInfo || 'Web Browser',
        expiresAt,
        refreshExpiresAt,
        createdAt,
        createdAt
      );

    const user: AuthUser = {
      id: userRow.id,
      username: userRow.username,
      role: userRow.role as UserRole,
      name: userRow.name,
      email: userRow.email || undefined,
      phone: userRow.phone || undefined,
      token,
      meta: { loginTime: createdAt },
    };

    return {
      success: true,
      user,
      token,
      refreshToken,
      expiresAt,
    };
  }

  public validateSession(token: string): SessionValidationResult | null {
    if (!token) return null;
    const now = new Date().toISOString();
    const row = this.db
      .prepare(
        `SELECT s.token, s.expires_at, s.revoked_at, u.id, u.username, u.role, u.name, u.email, u.phone, u.status
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token = ?`
      )
      .get(token) as any;

    if (!row || row.revoked_at || row.status !== 'active' || row.expires_at <= now) {
      return null;
    }

    this.db.prepare(`UPDATE sessions SET last_seen_at = ? WHERE token = ?`).run(now, token);

    return {
      token: row.token,
      expiresAt: row.expires_at,
      user: {
        id: row.id,
        username: row.username,
        role: row.role as UserRole,
        name: row.name,
        email: row.email || undefined,
        phone: row.phone || undefined,
        token: row.token,
      },
    };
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
    const row = this.db
      .prepare(
        `SELECT s.*, u.username, u.name, u.email, u.phone, u.status
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.refresh_token = ?`
      )
      .get(refreshToken) as any;

    if (!row || row.revoked_at || row.status !== 'active' || row.refresh_expires_at <= nowIso) {
      return { success: false, error: 'Refresh token invalid or expired' };
    }

    const newToken = `ecoloop_${row.role}_${crypto.randomUUID().replace(/-/g, '')}`;
    const newRefresh = `ecolref_${crypto.randomUUID().replace(/-/g, '')}`;
    const newExpires = new Date(nowMs + SESSION_TTL_MS).toISOString();
    const newRefreshExpires = new Date(nowMs + REFRESH_TTL_MS).toISOString();

    this.runTransaction(() => {
      this.db.prepare(`UPDATE sessions SET revoked_at = ? WHERE token = ?`).run(nowIso, row.token);
      this.db
        .prepare(
          `INSERT INTO sessions (token, refresh_token, user_id, role, device_info, expires_at, refresh_expires_at, created_at, last_seen_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          newToken,
          newRefresh,
          row.user_id,
          row.role,
          row.device_info,
          newExpires,
          newRefreshExpires,
          nowIso,
          nowIso
        );
    });

    return {
      success: true,
      token: newToken,
      refreshToken: newRefresh,
      expiresAt: newExpires,
      user: {
        id: row.user_id,
        username: row.username,
        role: row.role as UserRole,
        name: row.name,
        email: row.email || undefined,
        phone: row.phone || undefined,
        token: newToken,
      },
    };
  }

  public logoutSession(token: string): boolean {
    const now = new Date().toISOString();
    const info = this.db
      .prepare(`UPDATE sessions SET revoked_at = ? WHERE token = ? AND revoked_at IS NULL`)
      .run(now, token);
    return info.changes > 0;
  }

  public getUserSessions(userId: string): Array<{
    deviceInfo: string;
    createdAt: string;
    lastSeenAt: string;
    expiresAt: string;
    isCurrent?: boolean;
  }> {
    const now = new Date().toISOString();
    const rows = this.db
      .prepare(
        `SELECT token, device_info, created_at, last_seen_at, expires_at
         FROM sessions
         WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
         ORDER BY last_seen_at DESC`
      )
      .all(userId, now) as any[];
    return rows.map((r) => ({
      deviceInfo: r.device_info || 'Web Browser',
      createdAt: r.created_at,
      lastSeenAt: r.last_seen_at,
      expiresAt: r.expires_at,
    }));
  }

  // ==================== ROW MAPPERS ====================

  private mapResident(row: any): ResidentProfile {
    return {
      id: row.id,
      name: row.name,
      username: row.username,
      phone: row.phone,
      email: row.email,
      address: row.address,
      ward: row.ward,
      apartment: row.apartment,
      society: row.society,
      avatarUrl: row.avatar_url || undefined,
      totalDeposits: row.total_deposits,
      cleanStreak: row.clean_streak,
      walletBalance: Number(row.wallet_balance.toFixed(2)),
      reservedBalance: Number((row.reserved_balance ?? 0).toFixed(2)),
      lifetimeEarnings: Number(row.lifetime_earnings.toFixed(2)),
      status: row.status,
      registeredDate: row.registered_date,
      pointsWeekly: row.points_weekly,
      pointsMonthly: row.points_monthly,
      pointsAnnual: row.points_annual,
      pointsAllTime: row.points_all_time,
      totalKgRecycled: Number(row.total_kg_recycled.toFixed(1)),
      badges: sanitizeJson<string[]>(row.badges_json, []),
      privacyHideFlat: Boolean(row.privacy_hide_flat),
      version: row.version,
      updatedAt: row.updated_at,
    };
  }

  private mapPublicLeaderboardResident(row: any): ResidentProfile {
    const hideFlat = Boolean(row.privacy_hide_flat);
    return {
      id: row.id,
      name: row.name,
      username: '',
      phone: '',
      email: '',
      address: row.ward,
      ward: row.ward,
      apartment: hideFlat ? 'Flat Protected' : row.apartment,
      society: row.society,
      avatarUrl: row.avatar_url || undefined,
      totalDeposits: row.total_deposits,
      cleanStreak: row.clean_streak,
      walletBalance: 0,
      reservedBalance: 0,
      lifetimeEarnings: 0,
      status: row.status,
      registeredDate: row.registered_date,
      pointsWeekly: row.points_weekly,
      pointsMonthly: row.points_monthly,
      pointsAnnual: row.points_annual,
      pointsAllTime: row.points_all_time,
      totalKgRecycled: Number(row.total_kg_recycled.toFixed(1)),
      badges: sanitizeJson<string[]>(row.badges_json, []),
      privacyHideFlat: hideFlat,
      version: row.version,
      updatedAt: row.updated_at,
    };
  }

  private mapWorker(row: any): WorkerProfile {
    return {
      id: row.id,
      name: row.name,
      username: row.username,
      phone: row.phone,
      email: row.email,
      role: row.role,
      zone: row.zone,
      rating: row.rating,
      status: row.status,
      assignedTasksCount: row.assigned_tasks_count,
      completedTasksCount: row.completed_tasks_count,
      monthlyStipend: row.monthly_stipend,
      registeredDate: row.registered_date,
    };
  }

  private mapComplaint(row: any): Complaint {
    return {
      id: row.id,
      residentId: row.resident_id,
      residentName: row.resident_name,
      residentPhone: row.resident_phone,
      residentAddress: row.resident_address,
      ward: row.ward,
      category: row.category,
      title: row.title,
      description: row.description,
      photoUrl: row.photo_url || undefined,
      priority: row.priority,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      assignedWorkerId: row.assigned_worker_id || undefined,
      assignedWorkerName: row.assigned_worker_name || undefined,
      assignedAt: row.assigned_at || undefined,
      workerNotes: row.worker_notes || undefined,
      completionProofPhoto: row.completion_proof_photo || undefined,
      updates: sanitizeJson<ComplaintUpdate[]>(row.updates_json, []),
    };
  }

  private mapPayout(row: any): PayoutRecord {
    return {
      id: row.id,
      residentId: row.resident_id,
      residentName: row.resident_name,
      amount: Number(row.amount.toFixed(2)),
      upiId: row.upi_id,
      utr: row.utr,
      authCode: row.auth_code,
      status: row.status as WithdrawalStatus,
      idempotencyKey: row.idempotency_key || undefined,
      reviewedBy: row.reviewed_by || undefined,
      reviewerName: row.reviewer_name || undefined,
      reviewNote: row.review_note || undefined,
      failureReason: row.failure_reason || undefined,
      timestamp: row.created_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      completedAt: row.completed_at || undefined,
    };
  }

  private mapWalletTx(row: any): WalletTransactionRecord {
    return {
      id: row.id,
      residentId: row.resident_id,
      type: row.type,
      amount: Number(row.amount.toFixed(2)),
      previousBalance: Number(row.previous_balance.toFixed(2)),
      resultingBalance: Number(row.resulting_balance.toFixed(2)),
      status: row.status,
      referenceId: row.reference_id || undefined,
      paymentRef: row.payment_ref || undefined,
      idempotencyKey: row.idempotency_key || undefined,
      actorId: row.actor_id,
      actorRole: row.actor_role,
      reason: row.reason || undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  // ==================== SCOPED BOOTSTRAP ====================

  public getBootstrapForUser(user: AuthUser): DatabaseSnapshot {
    const revision = this.getRevision();
    const rawResidents = this.db.prepare(`SELECT * FROM residents ORDER BY rowid ASC`).all() as any[];
    const rawWorkers = this.db.prepare(`SELECT * FROM workers ORDER BY rowid ASC`).all() as any[];
    const rawComplaints = this.db
      .prepare(`SELECT * FROM complaints ORDER BY created_at DESC`)
      .all() as any[];
    const rawPickups = this.db.prepare(`SELECT * FROM pickups ORDER BY id ASC`).all() as any[];
    const rawKiosks = this.db.prepare(`SELECT * FROM kiosks ORDER BY id ASC`).all() as any[];
    const rawFlagged = this.db.prepare(`SELECT * FROM flagged_bags ORDER BY id ASC`).all() as any[];
    const rawPoints = this.db.prepare(`SELECT * FROM points_config`).all() as any[];
    const rawRewards = this.db.prepare(`SELECT * FROM rewards`).all() as any[];

    const pointsConfig: PointsRuleConfig[] = rawPoints.map((r) => ({
      activity: r.activity,
      labelEn: r.label_en,
      labelHi: r.label_hi,
      unit: r.unit,
      pointsPerUnit: r.points_per_unit,
      description: r.description,
    }));

    const rewards: RedeemableReward[] = rawRewards.map((rw) => ({
      id: rw.id,
      title: rw.title,
      category: rw.category,
      description: rw.description,
      pointsCost: rw.points_cost,
      inrValue: rw.inr_value,
      iconName: rw.icon_name,
      availableStock: rw.available_stock,
      sponsoredBy: rw.sponsored_by || undefined,
    }));

    if (user.role === 'admin') {
      return {
        revision,
        residents: rawResidents.map((r) => this.mapResident(r)),
        workers: rawWorkers.map((w) => this.mapWorker(w)),
        complaints: rawComplaints.map((c) => this.mapComplaint(c)),
        pickups: rawPickups.map((p) => ({
          id: p.id,
          household: p.household,
          address: p.address,
          ward: p.ward,
          greenBags: p.green_bags,
          blueBags: p.blue_bags,
          estWeightKg: p.est_weight_kg,
          commissionInr: p.commission_inr,
          timeSlot: p.time_slot,
          status: p.status,
        })),
        kiosks: rawKiosks.map((k) => ({
          id: k.id,
          location: k.location,
          ward: k.ward,
          greenBagStock: k.green_bag_stock,
          blueBagStock: k.blue_bag_stock,
          binFillPct: k.bin_fill_pct,
          online: Boolean(k.online),
          lastSync: k.last_sync,
        })),
        flaggedBags: rawFlagged.map((b) => ({
          id: b.id,
          bagCode: b.bag_code,
          residentName: b.resident_name,
          kioskId: b.kiosk_id,
          bagColor: b.bag_color,
          weightKg: b.weight_kg,
          aiPurityPct: b.ai_purity_pct,
          reasonEn: b.reason_en,
          reasonHi: b.reason_hi,
          timestamp: b.timestamp,
          reviewStatus: b.review_status,
        })),
        notifications: this.getNotifications('admin'),
        pointsConfig,
        verifications: this.getVerifications(),
        certificates: this.getCertificates(),
        rewards,
        redemptions: this.getRedemptions(),
        payouts: this.getPayouts(),
        walletTransactions: this.getWalletTransactions(),
      };
    }

    if (user.role === 'worker') {
      const workerOwn = rawWorkers.filter((w) => w.id === user.id).map((w) => this.mapWorker(w));
      const assignedComplaints = rawComplaints
        .filter((c) => c.assigned_worker_id === user.id)
        .map((c) => this.mapComplaint(c));
      return {
        revision,
        residents: [], // Workers cannot browse private resident wallets
        workers: workerOwn,
        complaints: assignedComplaints,
        pickups: rawPickups.map((p) => ({
          id: p.id,
          household: p.household,
          address: p.address,
          ward: p.ward,
          greenBags: p.green_bags,
          blueBags: p.blue_bags,
          estWeightKg: p.est_weight_kg,
          commissionInr: p.commission_inr,
          timeSlot: p.time_slot,
          status: p.status,
        })),
        kiosks: rawKiosks.map((k) => ({
          id: k.id,
          location: k.location,
          ward: k.ward,
          greenBagStock: k.green_bag_stock,
          blueBagStock: k.blue_bag_stock,
          binFillPct: k.bin_fill_pct,
          online: Boolean(k.online),
          lastSync: k.last_sync,
        })),
        flaggedBags: [],
        notifications: this.getNotifications('worker', user.id),
        pointsConfig,
        verifications: [],
        certificates: [],
        rewards: [],
        redemptions: [],
        payouts: [],
        walletTransactions: [],
      };
    }

    // RESIDENT role: Full own profile + public leaderboard fields only for peers; strictly own payouts/transactions/complaints/notifications
    const scopedResidents = rawResidents.map((r) =>
      r.id === user.id ? this.mapResident(r) : this.mapPublicLeaderboardResident(r)
    );
    const ownComplaints = rawComplaints
      .filter((c) => c.resident_id === user.id)
      .map((c) => this.mapComplaint(c));

    return {
      revision,
      residents: scopedResidents,
      workers: [],
      complaints: ownComplaints,
      pickups: [],
      kiosks: rawKiosks.map((k) => ({
        id: k.id,
        location: k.location,
        ward: k.ward,
        greenBagStock: k.green_bag_stock,
        blueBagStock: k.blue_bag_stock,
        binFillPct: k.bin_fill_pct,
        online: Boolean(k.online),
        lastSync: k.last_sync,
      })),
      flaggedBags: [],
      notifications: this.getNotifications('resident', user.id),
      pointsConfig,
      verifications: this.getVerifications(user.id),
      certificates: this.getCertificates(user.id),
      rewards,
      redemptions: this.getRedemptions(user.id),
      payouts: this.getPayouts(user.id),
      walletTransactions: this.getWalletTransactions(user.id),
    };
  }

  // ==================== RESIDENTS ====================

  public getResidents(): ResidentProfile[] {
    const rows = this.db.prepare(`SELECT * FROM residents ORDER BY rowid ASC`).all() as any[];
    return rows.map((r) => this.mapResident(r));
  }

  public getResidentById(id: string): ResidentProfile | undefined {
    const row = this.db.prepare(`SELECT * FROM residents WHERE id = ?`).get(id) as any;
    return row ? this.mapResident(row) : undefined;
  }

  public addResident(data: Partial<ResidentProfile>): ResidentProfile {
    const now = new Date().toISOString();
    const { resident, revision } = this.runTransaction(() => {
      const countRow = this.db.prepare(`SELECT COUNT(*) as c FROM residents`).get() as { c: number };
      const nextNum = 1040 + countRow.c + 1;
      const newId = data.id || `RES-${nextNum}`;
      const cleanName = (data.name || 'New Resident').trim();
      const baseUser = (data.username || cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || newId.toLowerCase())
        .trim()
        .toLowerCase();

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

      this.db
        .prepare(
          `INSERT INTO residents (
            id, name, username, phone, email, address, ward, apartment, society, avatar_url,
            total_deposits, clean_streak, wallet_balance, reserved_balance, lifetime_earnings,
            status, registered_date, points_weekly, points_monthly, points_annual, points_all_time,
            total_kg_recycled, badges_json, privacy_hide_flat, version, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
        )
        .run(
          newRes.id,
          newRes.name,
          newRes.username,
          newRes.phone,
          newRes.email,
          newRes.address,
          newRes.ward,
          newRes.apartment,
          newRes.society || 'Green Glen Apartments',
          newRes.avatarUrl || null,
          newRes.totalDeposits,
          newRes.cleanStreak,
          newRes.walletBalance,
          0,
          newRes.lifetimeEarnings,
          newRes.status,
          newRes.registeredDate,
          newRes.pointsWeekly,
          newRes.pointsMonthly,
          newRes.pointsAnnual,
          newRes.pointsAllTime,
          newRes.totalKgRecycled,
          JSON.stringify(newRes.badges),
          newRes.privacyHideFlat ? 1 : 0,
          now
        );

      this.db
        .prepare(
          `INSERT INTO users (id, username, password_hash, role, name, email, phone, status, created_at, updated_at)
           VALUES (?, ?, ?, 'resident', ?, ?, ?, 'active', ?, ?)`
        )
        .run(
          newRes.id,
          newRes.username,
          hashPassword('password'),
          newRes.name,
          newRes.email,
          newRes.phone,
          now,
          now
        );

      const rev = this.getOrBumpRevision(true);
      return { resident: newRes, revision: rev };
    });

    eventHub.emitScopedEvent({
      eventType: 'profile_updated',
      revision,
      ownerUserId: resident.id,
      publicLeaderboardRefresh: true,
      recordId: resident.id,
      summary: `New resident enrolled: ${resident.name}`,
    });

    return resident;
  }

  public updateResidentProfile(
    id: string,
    updates: Partial<ResidentProfile>,
    actorRole: UserRole
  ): ResidentProfile | null {
    const now = new Date().toISOString();
    const result = this.runTransaction(() => {
      const existing = this.db.prepare(`SELECT * FROM residents WHERE id = ?`).get(id) as any;
      if (!existing) return null;

      // Security: Residents may ONLY edit safe personal fields, never walletBalance or points!
      const safeName = updates.name !== undefined ? updates.name.trim() : existing.name;
      const safePhone = updates.phone !== undefined ? updates.phone.trim() : existing.phone;
      const safeEmail = updates.email !== undefined ? updates.email.trim() : existing.email;
      const safeAddress = updates.address !== undefined ? updates.address.trim() : existing.address;
      const safeApartment =
        updates.apartment !== undefined ? updates.apartment.trim() : existing.apartment;
      const safePrivacy =
        updates.privacyHideFlat !== undefined
          ? updates.privacyHideFlat
            ? 1
            : 0
          : existing.privacy_hide_flat;

      const safeWard =
        actorRole === 'admin' && updates.ward !== undefined ? updates.ward : existing.ward;
      const safeSociety =
        actorRole === 'admin' && updates.society !== undefined ? updates.society : existing.society;
      const safeStatus =
        actorRole === 'admin' && updates.status !== undefined ? updates.status : existing.status;

      this.db
        .prepare(
          `UPDATE residents
           SET name = ?, phone = ?, email = ?, address = ?, apartment = ?,
               ward = ?, society = ?, status = ?, privacy_hide_flat = ?,
               version = version + 1, updated_at = ?
           WHERE id = ?`
        )
        .run(
          safeName,
          safePhone,
          safeEmail,
          safeAddress,
          safeApartment,
          safeWard,
          safeSociety,
          safeStatus,
          safePrivacy,
          now,
          id
        );

      this.db
        .prepare(`UPDATE users SET name = ?, email = ?, phone = ?, updated_at = ? WHERE id = ?`)
        .run(safeName, safeEmail, safePhone, now, id);

      const updatedRow = this.db.prepare(`SELECT * FROM residents WHERE id = ?`).get(id) as any;
      const rev = this.getOrBumpRevision(true);
      return { resident: this.mapResident(updatedRow), revision: rev };
    });

    if (!result) return null;

    eventHub.emitScopedEvent({
      eventType: 'profile_updated',
      revision: result.revision,
      ownerUserId: id,
      publicLeaderboardRefresh: true,
      recordId: id,
      summary: `Profile updated for ${result.resident.name}`,
      privateData: { resident: result.resident },
    });

    return result.resident;
  }

  // ==================== WORKERS ====================

  public getWorkers(): WorkerProfile[] {
    const rows = this.db.prepare(`SELECT * FROM workers ORDER BY rowid ASC`).all() as any[];
    return rows.map((w) => this.mapWorker(w));
  }

  public addWorker(data: Partial<WorkerProfile>): WorkerProfile {
    const now = new Date().toISOString();
    const { worker, revision } = this.runTransaction(() => {
      const countRow = this.db.prepare(`SELECT COUNT(*) as c FROM workers`).get() as { c: number };
      const newId = data.id || `EL-W-${110 + countRow.c + 1}`;
      const name = (data.name || 'New Worker').trim();
      const username = (data.username || name.toLowerCase().replace(/[^a-z0-9]/g, '') || newId.toLowerCase())
        .trim()
        .toLowerCase();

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

      this.db
        .prepare(
          `INSERT INTO workers (
            id, name, username, phone, email, role, zone, rating, status,
            assigned_tasks_count, completed_tasks_count, monthly_stipend, registered_date, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          newWorker.id,
          newWorker.name,
          newWorker.username,
          newWorker.phone,
          newWorker.email,
          newWorker.role,
          newWorker.zone,
          newWorker.rating,
          newWorker.status,
          newWorker.assignedTasksCount,
          newWorker.completedTasksCount,
          newWorker.monthlyStipend ?? 6500,
          newWorker.registeredDate,
          now
        );

      this.db
        .prepare(
          `INSERT INTO users (id, username, password_hash, role, name, email, phone, status, created_at, updated_at)
           VALUES (?, ?, ?, 'worker', ?, ?, ?, 'active', ?, ?)`
        )
        .run(
          newWorker.id,
          newWorker.username,
          hashPassword('password'),
          newWorker.name,
          newWorker.email,
          newWorker.phone,
          now,
          now
        );

      const rev = this.getOrBumpRevision(true);
      return { worker: newWorker, revision: rev };
    });

    eventHub.emitScopedEvent({
      eventType: 'worker_updated',
      revision,
      ownerUserId: worker.id,
      recordId: worker.id,
      summary: `New field worker registered: ${worker.name}`,
    });

    return worker;
  }

  // ==================== WALLET, WITHDRAWALS & AUDIT LEDGER ====================

  public getPayouts(residentId?: string): PayoutRecord[] {
    const rows = residentId
      ? (this.db
          .prepare(`SELECT * FROM payouts WHERE resident_id = ? ORDER BY created_at DESC`)
          .all(residentId) as any[])
      : (this.db.prepare(`SELECT * FROM payouts ORDER BY created_at DESC`).all() as any[]);
    return rows.map((r) => this.mapPayout(r));
  }

  public getPayoutById(payoutId: string): PayoutRecord | undefined {
    const row = this.db.prepare(`SELECT * FROM payouts WHERE id = ?`).get(payoutId) as any;
    return row ? this.mapPayout(row) : undefined;
  }

  public getWalletTransactions(residentId?: string): WalletTransactionRecord[] {
    const rows = residentId
      ? (this.db
          .prepare(`SELECT * FROM wallet_transactions WHERE resident_id = ? ORDER BY created_at DESC`)
          .all(residentId) as any[])
      : (this.db
          .prepare(`SELECT * FROM wallet_transactions ORDER BY created_at DESC`)
          .all() as any[]);
    return rows.map((r) => this.mapWalletTx(r));
  }

  /**
   * Step 1 & 2: Atomic Withdrawal Request + Reservation inside BEGIN IMMEDIATE SQLite transaction.
   * Guarantees zero race conditions, zero negative balances, and idempotent replay safety.
   */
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

    const txResult = this.runTransaction(() => {
      // 1. Idempotency check BEFORE modifying balance
      if (idempotencyKey) {
        const existingPayoutRow = this.db
          .prepare(`SELECT * FROM payouts WHERE idempotency_key = ?`)
          .get(idempotencyKey) as any;
        if (existingPayoutRow) {
          const resRow = this.db
            .prepare(`SELECT wallet_balance, reserved_balance FROM residents WHERE id = ?`)
            .get(existingPayoutRow.resident_id) as any;
          const txRow = this.db
            .prepare(`SELECT * FROM wallet_transactions WHERE reference_id = ? ORDER BY created_at DESC LIMIT 1`)
            .get(existingPayoutRow.id) as any;
          return {
            success: true as const,
            deduplicated: true,
            payout: this.mapPayout(existingPayoutRow),
            newBalance: Number((resRow?.wallet_balance ?? 0).toFixed(2)),
            reservedBalance: Number((resRow?.reserved_balance ?? 0).toFixed(2)),
            transaction: txRow ? this.mapWalletTx(txRow) : undefined,
            revision: this.getRevision(),
          };
        }
      }

      // 2. Lock-checked resident balance lookup
      const resRow = this.db.prepare(`SELECT * FROM residents WHERE id = ?`).get(params.residentId) as any;
      if (!resRow) {
        return { success: false as const, code: 'NOT_FOUND', error: 'Resident account not found.' };
      }
      if (resRow.status !== 'active') {
        return { success: false as const, code: 'ACCOUNT_SUSPENDED', error: 'Account is suspended.' };
      }

      const prevBalance = Number(resRow.wallet_balance);
      const prevReserved = Number(resRow.reserved_balance ?? 0);

      if (amount > prevBalance) {
        return {
          success: false as const,
          code: 'INSUFFICIENT_BALANCE',
          error: `Insufficient wallet balance. Available: ₹${prevBalance.toFixed(2)}, Requested: ₹${amount.toFixed(2)}`,
        };
      }

      const newBalance = Number((prevBalance - amount).toFixed(2));
      const newReserved = Number((prevReserved + amount).toFixed(2));
      const now = new Date().toISOString();

      // 3. Atomic SQL update guarded by wallet_balance >= amount check
      const updateInfo = this.db
        .prepare(
          `UPDATE residents
           SET wallet_balance = ?, reserved_balance = ?, version = version + 1, updated_at = ?
           WHERE id = ? AND wallet_balance >= ?`
        )
        .run(newBalance, newReserved, now, resRow.id, amount);

      if (updateInfo.changes !== 1) {
        return {
          success: false as const,
          code: 'CONCURRENCY_CONFLICT',
          error: 'Insufficient balance due to concurrent transaction.',
        };
      }

      // 4. Create unique payout record in 'pending' status (awaiting settlement/approval)
      const payoutId = `PAY-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const utr = `UPI${Date.now().toString().slice(-8)}${crypto.randomInt(1000, 9999)}`;
      const authCode = `AUTH-${crypto.randomInt(100000, 999999)}`;

      this.db
        .prepare(
          `INSERT INTO payouts (
            id, resident_id, resident_name, amount, upi_id, utr, auth_code,
            status, idempotency_key, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
        )
        .run(
          payoutId,
          resRow.id,
          resRow.name,
          amount,
          cleanUpi,
          utr,
          authCode,
          idempotencyKey || null,
          now,
          now
        );

      // 5. Record immutable financial audit ledger entry
      const txId = `TXN-${Date.now().toString().slice(-6)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      this.db
        .prepare(
          `INSERT INTO wallet_transactions (
            id, resident_id, type, amount, previous_balance, resulting_balance, status,
            reference_id, payment_ref, idempotency_key, actor_id, actor_role, reason, created_at, updated_at
          ) VALUES (?, ?, 'withdrawal_reserve', ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          txId,
          resRow.id,
          -amount,
          prevBalance,
          newBalance,
          payoutId,
          utr,
          idempotencyKey || null,
          params.actorId,
          params.actorRole,
          `Withdrawal requested & ₹${amount.toFixed(2)} reserved for ${cleanUpi}`,
          now,
          now
        );

      // 6. Notifications for Resident and Admin
      this.insertNotificationInternal({
        recipientRole: 'resident',
        recipientId: resRow.id,
        type: 'payout_processed',
        title: `Withdrawal Requested: ₹${amount.toFixed(2)} (Pending)`,
        message: `₹${amount.toFixed(2)} reserved from wallet for ${cleanUpi}. Ref: ${payoutId} · UTR: ${utr}.`,
        timestamp: now,
        read: false,
        linkId: payoutId,
      });

      this.insertNotificationInternal({
        recipientRole: 'admin',
        type: 'payout_processed',
        title: `Withdrawal Pending Approval: ${payoutId}`,
        message: `${resRow.name} (${resRow.id}) requested ₹${amount.toFixed(2)} to ${cleanUpi}.`,
        timestamp: now,
        read: false,
        linkId: payoutId,
      });

      const payoutRow = this.db.prepare(`SELECT * FROM payouts WHERE id = ?`).get(payoutId) as any;
      const txRow = this.db.prepare(`SELECT * FROM wallet_transactions WHERE id = ?`).get(txId) as any;
      const revision = this.getOrBumpRevision(true);

      return {
        success: true as const,
        deduplicated: false,
        payout: this.mapPayout(payoutRow),
        newBalance,
        reservedBalance: newReserved,
        transaction: this.mapWalletTx(txRow),
        revision,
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

  /**
   * Transitions withdrawal lifecycle atomically:
   * - pending -> approved | processing | completed | rejected | failed
   * - approved -> processing | completed | rejected | failed
   * - processing -> completed | failed | rejected
   * Restores reserved funds automatically on 'rejected' or 'failed'.
   */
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

    const result = this.runTransaction(() => {
      const payoutRow = this.db.prepare(`SELECT * FROM payouts WHERE id = ?`).get(params.payoutId) as any;
      if (!payoutRow) {
        return { success: false as const, code: 'NOT_FOUND', error: 'Withdrawal record not found.' };
      }

      const currentStatus = payoutRow.status as WithdrawalStatus;
      if (currentStatus === params.targetStatus) {
        const resRow = this.db.prepare(`SELECT wallet_balance, reserved_balance FROM residents WHERE id = ?`).get(payoutRow.resident_id) as any;
        return {
          success: true as const,
          idempotent: true,
          payout: this.mapPayout(payoutRow),
          newBalance: Number((resRow?.wallet_balance ?? 0).toFixed(2)),
          reservedBalance: Number((resRow?.reserved_balance ?? 0).toFixed(2)),
          revision: this.getRevision(),
          residentId: payoutRow.resident_id as string,
        };
      }

      if (!ALLOWED_TRANSITIONS[currentStatus].includes(params.targetStatus)) {
        return {
          success: false as const,
          code: 'INVALID_STATE_TRANSITION',
          error: `Cannot change withdrawal ${payoutRow.id} from '${currentStatus}' to '${params.targetStatus}'.`,
        };
      }

      const resRow = this.db.prepare(`SELECT * FROM residents WHERE id = ?`).get(payoutRow.resident_id) as any;
      if (!resRow) {
        return { success: false as const, code: 'RESIDENT_NOT_FOUND', error: 'Resident not found.' };
      }

      const now = new Date().toISOString();
      const amount = Number(payoutRow.amount);
      let newWalletBalance = Number(resRow.wallet_balance);
      let newReservedBalance = Number(resRow.reserved_balance ?? 0);
      const utr = params.gatewayUtr || payoutRow.utr;
      const reviewNote = params.reason?.trim() || payoutRow.review_note || null;

      if (params.targetStatus === 'completed') {
        newReservedBalance = Number(Math.max(0, newReservedBalance - amount).toFixed(2));
        this.db
          .prepare(
            `UPDATE residents SET reserved_balance = ?, version = version + 1, updated_at = ? WHERE id = ?`
          )
          .run(newReservedBalance, now, resRow.id);

        this.db
          .prepare(
            `UPDATE payouts
             SET status = 'completed', utr = ?, reviewed_by = COALESCE(reviewed_by, ?),
                 reviewer_name = COALESCE(reviewer_name, ?), review_note = ?,
                 updated_at = ?, completed_at = ?
             WHERE id = ?`
          )
          .run(
            utr,
            params.actorId,
            params.actorName || params.actorId,
            reviewNote,
            now,
            now,
            payoutRow.id
          );

        const txId = `TXN-${Date.now().toString().slice(-6)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        this.db
          .prepare(
            `INSERT INTO wallet_transactions (
              id, resident_id, type, amount, previous_balance, resulting_balance, status,
              reference_id, payment_ref, actor_id, actor_role, reason, created_at, updated_at
            ) VALUES (?, ?, 'withdrawal_complete', ?, ?, ?, 'completed', ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            txId,
            resRow.id,
            amount,
            newWalletBalance,
            newWalletBalance,
            payoutRow.id,
            utr,
            params.actorId,
            params.actorRole,
            reviewNote || `UPI payout settled & completed (UTR: ${utr})`,
            now,
            now
          );

        this.insertNotificationInternal({
          recipientRole: 'resident',
          recipientId: resRow.id,
          type: 'payout_processed',
          title: `UPI Payout Completed: ₹${amount.toFixed(2)}`,
          message: `Transfer to ${payoutRow.upi_id} is completed. Bank UTR: ${utr}.`,
          timestamp: now,
          read: false,
          linkId: payoutRow.id,
        });
      } else if (params.targetStatus === 'rejected' || params.targetStatus === 'failed') {
        // Atomically restore reserved amount back to available wallet_balance
        const prevBalance = newWalletBalance;
        newWalletBalance = Number((prevBalance + amount).toFixed(2));
        newReservedBalance = Number(Math.max(0, newReservedBalance - amount).toFixed(2));

        this.db
          .prepare(
            `UPDATE residents
             SET wallet_balance = ?, reserved_balance = ?, version = version + 1, updated_at = ?
             WHERE id = ?`
          )
          .run(newWalletBalance, newReservedBalance, now, resRow.id);

        this.db
          .prepare(
            `UPDATE payouts
             SET status = ?, reviewed_by = ?, reviewer_name = ?,
                 review_note = ?, failure_reason = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            params.targetStatus,
            params.actorId,
            params.actorName || params.actorId,
            params.targetStatus === 'rejected' ? reviewNote : payoutRow.review_note,
            params.targetStatus === 'failed' ? reviewNote : payoutRow.failure_reason,
            now,
            payoutRow.id
          );

        const txId = `TXN-${Date.now().toString().slice(-6)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        this.db
          .prepare(
            `INSERT INTO wallet_transactions (
              id, resident_id, type, amount, previous_balance, resulting_balance, status,
              reference_id, payment_ref, actor_id, actor_role, reason, created_at, updated_at
            ) VALUES (?, ?, 'withdrawal_refund', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            txId,
            resRow.id,
            amount,
            prevBalance,
            newWalletBalance,
            params.targetStatus,
            payoutRow.id,
            utr,
            params.actorId,
            params.actorRole,
            `₹${amount.toFixed(2)} restored to wallet (${params.targetStatus}${reviewNote ? `: ${reviewNote}` : ''})`,
            now,
            now
          );

        this.insertNotificationInternal({
          recipientRole: 'resident',
          recipientId: resRow.id,
          type: 'payout_processed',
          title: `Withdrawal ${params.targetStatus === 'rejected' ? 'Rejected' : 'Failed'} & Refunded`,
          message: `₹${amount.toFixed(2)} from ${payoutRow.id} has been restored to your wallet.${reviewNote ? ` Reason: ${reviewNote}` : ''}`,
          timestamp: now,
          read: false,
          linkId: payoutRow.id,
        });
      } else {
        // approved or processing
        this.db
          .prepare(
            `UPDATE payouts
             SET status = ?, reviewed_by = ?, reviewer_name = ?, review_note = ?, updated_at = ?
             WHERE id = ?`
          )
          .run(
            params.targetStatus,
            params.actorId,
            params.actorName || params.actorId,
            reviewNote,
            now,
            payoutRow.id
          );

        this.insertNotificationInternal({
          recipientRole: 'resident',
          recipientId: resRow.id,
          type: 'payout_processed',
          title: `Withdrawal ${params.targetStatus.toUpperCase()}: ₹${amount.toFixed(2)}`,
          message: `Your withdrawal ${payoutRow.id} is now ${params.targetStatus}.${reviewNote ? ` Note: ${reviewNote}` : ''}`,
          timestamp: now,
          read: false,
          linkId: payoutRow.id,
        });
      }

      const updatedPayout = this.db.prepare(`SELECT * FROM payouts WHERE id = ?`).get(payoutRow.id) as any;
      const revision = this.getOrBumpRevision(true);

      return {
        success: true as const,
        idempotent: false,
        payout: this.mapPayout(updatedPayout),
        newBalance: newWalletBalance,
        reservedBalance: newReservedBalance,
        revision,
        residentId: resRow.id as string,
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

    const txRes = this.runTransaction(() => {
      if (params.idempotencyKey) {
        const existingTx = this.db
          .prepare(`SELECT * FROM wallet_transactions WHERE idempotency_key = ?`)
          .get(params.idempotencyKey) as any;
        if (existingTx) {
          const resRow = this.db.prepare(`SELECT wallet_balance FROM residents WHERE id = ?`).get(existingTx.resident_id) as any;
          return {
            success: true as const,
            deduplicated: true,
            newBalance: Number(resRow.wallet_balance.toFixed(2)),
            transaction: this.mapWalletTx(existingTx),
            revision: this.getRevision(),
          };
        }
      }

      const resRow = this.db.prepare(`SELECT * FROM residents WHERE id = ?`).get(params.residentId) as any;
      if (!resRow) return { success: false as const, error: 'Resident not found.' };

      const prevBal = Number(resRow.wallet_balance);
      const newBal = Number((prevBal + delta).toFixed(2));
      if (newBal < 0) {
        return {
          success: false as const,
          error: `Adjustment would cause negative wallet balance (Current: ₹${prevBal.toFixed(2)}).`,
        };
      }

      const now = new Date().toISOString();
      const newLifetime = delta > 0 ? Number((resRow.lifetime_earnings + delta).toFixed(2)) : resRow.lifetime_earnings;

      this.db
        .prepare(
          `UPDATE residents SET wallet_balance = ?, lifetime_earnings = ?, version = version + 1, updated_at = ? WHERE id = ?`
        )
        .run(newBal, newLifetime, now, resRow.id);

      const txId = `TXN-ADM-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      this.db
        .prepare(
          `INSERT INTO wallet_transactions (
            id, resident_id, type, amount, previous_balance, resulting_balance, status,
            idempotency_key, actor_id, actor_role, reason, created_at, updated_at
          ) VALUES (?, ?, 'admin_adjustment', ?, ?, ?, 'completed', ?, ?, 'admin', ?, ?, ?)`
        )
        .run(
          txId,
          resRow.id,
          delta,
          prevBal,
          newBal,
          params.idempotencyKey || null,
          params.adminId,
          `${params.adminName}: ${cleanReason}`,
          now,
          now
        );

      this.insertNotificationInternal({
        recipientRole: 'resident',
        recipientId: resRow.id,
        type: 'payout_processed',
        title: `Wallet ${delta >= 0 ? 'Credited' : 'Adjusted'}: ${delta >= 0 ? '+' : ''}₹${delta.toFixed(2)}`,
        message: `Municipal Admin (${params.adminName}) adjustment: ${cleanReason}`,
        timestamp: now,
        read: false,
      });

      const txRow = this.db.prepare(`SELECT * FROM wallet_transactions WHERE id = ?`).get(txId) as any;
      const revision = this.getOrBumpRevision(true);

      return {
        success: true as const,
        deduplicated: false,
        newBalance: newBal,
        transaction: this.mapWalletTx(txRow),
        revision,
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

  public getComplaints(filter?: { residentId?: string; workerId?: string; status?: string }): Complaint[] {
    let list = (this.db.prepare(`SELECT * FROM complaints ORDER BY created_at DESC`).all() as any[]).map(
      (c) => this.mapComplaint(c)
    );
    if (filter?.residentId) list = list.filter((c) => c.residentId === filter.residentId);
    if (filter?.workerId) list = list.filter((c) => c.assignedWorkerId === filter.workerId);
    if (filter?.status) list = list.filter((c) => c.status === filter.status);
    return list;
  }

  public getComplaintById(id: string): Complaint | undefined {
    const row = this.db.prepare(`SELECT * FROM complaints WHERE id = ?`).get(id) as any;
    return row ? this.mapComplaint(row) : undefined;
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
    const { complaint, revision, deduplicated } = this.runTransaction(() => {
      if (data.idempotencyKey) {
        const existing = this.db
          .prepare(`SELECT * FROM complaints WHERE idempotency_key = ?`)
          .get(data.idempotencyKey) as any;
        if (existing) {
          return { complaint: this.mapComplaint(existing), revision: this.getRevision(), deduplicated: true };
        }
      }

      const countRow = this.db.prepare(`SELECT COUNT(*) as c FROM complaints`).get() as { c: number };
      const id = `CMP-2026-${String(82 + countRow.c).padStart(3, '0')}`;
      const updates: ComplaintUpdate[] = [
        {
          id: `UPD-${Date.now()}-1`,
          timestamp: now,
          authorRole: 'resident',
          authorName: data.residentName,
          message: 'Complaint submitted by resident.',
        },
      ];

      this.db
        .prepare(
          `INSERT INTO complaints (
            id, resident_id, resident_name, resident_phone, resident_address, ward, category,
            title, description, photo_url, priority, status, created_at, updated_at, updates_json, idempotency_key
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
        )
        .run(
          id,
          data.residentId,
          data.residentName,
          data.residentPhone,
          data.residentAddress,
          data.ward,
          data.category,
          data.title,
          data.description,
          data.photoUrl || null,
          data.priority || 'medium',
          now,
          now,
          JSON.stringify(updates),
          data.idempotencyKey || null
        );

      this.insertNotificationInternal({
        recipientRole: 'admin',
        type: 'complaint_created',
        title: `New Request: ${id}`,
        message: `${data.residentName} (${data.ward}): "${data.title}"`,
        timestamp: now,
        read: false,
        linkId: id,
      });

      const created = this.db.prepare(`SELECT * FROM complaints WHERE id = ?`).get(id) as any;
      return { complaint: this.mapComplaint(created), revision: this.getOrBumpRevision(true), deduplicated: false };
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
    const res = this.runTransaction(() => {
      const row = this.db.prepare(`SELECT * FROM complaints WHERE id = ?`).get(id) as any;
      if (!row) return null;

      const current = this.mapComplaint(row);
      const nextStatus: ComplaintStatus = updates.status || current.status;
      const nextPriority: ComplaintPriority = updates.priority || current.priority;
      const nextWorkerId = updates.assignedWorkerId ?? current.assignedWorkerId ?? null;
      const nextWorkerName = updates.assignedWorkerName ?? current.assignedWorkerName ?? null;
      const nextNotes = updates.workerNotes ?? current.workerNotes ?? null;
      const nextProof = updates.completionProofPhoto ?? current.completionProofPhoto ?? null;
      const assignedAt =
        updates.assignedWorkerId && updates.assignedWorkerId !== current.assignedWorkerId
          ? now
          : current.assignedAt || null;

      const updateLogs = [...current.updates];
      if (updates.updateNote || updates.status || updates.assignedWorkerId || updates.completionProofPhoto) {
        updateLogs.push({
          id: `UPD-${Date.now()}`,
          timestamp: now,
          authorRole: updates.authorRole || 'worker',
          authorName: updates.updatedBy || 'Staff',
          message:
            updates.updateNote ||
            (updates.assignedWorkerId && !current.assignedWorkerId
              ? `Assigned to ${nextWorkerName || nextWorkerId}.`
              : `Status updated to ${nextStatus.replace('_', ' ').toUpperCase()}.`),
          attachmentUrl: updates.completionProofPhoto,
        });
      }

      // Adjust worker counters if newly assigned or resolved
      if (updates.assignedWorkerId && updates.assignedWorkerId !== current.assignedWorkerId) {
        this.db
          .prepare(`UPDATE workers SET assigned_tasks_count = assigned_tasks_count + 1, updated_at = ? WHERE id = ?`)
          .run(now, updates.assignedWorkerId);
        this.insertNotificationInternal({
          recipientRole: 'worker',
          recipientId: updates.assignedWorkerId,
          type: 'complaint_assigned',
          title: `New Assigned Task: ${current.id}`,
          message: `${current.title} — ${current.ward}`,
          timestamp: now,
          read: false,
          linkId: current.id,
        });
      }

      if (nextStatus === 'resolved' && current.status !== 'resolved' && nextWorkerId) {
        this.db
          .prepare(`UPDATE workers SET completed_tasks_count = completed_tasks_count + 1, updated_at = ? WHERE id = ?`)
          .run(now, nextWorkerId);
      }

      this.db
        .prepare(
          `UPDATE complaints
           SET priority = ?, status = ?, assigned_worker_id = ?, assigned_worker_name = ?,
               assigned_at = ?, worker_notes = ?, completion_proof_photo = ?, updates_json = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          nextPriority,
          nextStatus,
          nextWorkerId,
          nextWorkerName,
          assignedAt,
          nextNotes,
          nextProof,
          JSON.stringify(updateLogs),
          now,
          id
        );

      if (!updates.commentOnly) {
        this.insertNotificationInternal({
          recipientRole: 'resident',
          recipientId: current.residentId,
          type: 'status_updated',
          title: `Update on ${current.id}: ${nextStatus.replace('_', ' ')}`,
          message: updates.updateNote || `Your complaint status is now ${nextStatus.replace('_', ' ')}.`,
          timestamp: now,
          read: false,
          linkId: current.id,
        });
      }

      const updatedRow = this.db.prepare(`SELECT * FROM complaints WHERE id = ?`).get(id) as any;
      return { complaint: this.mapComplaint(updatedRow), revision: this.getOrBumpRevision(true) };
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

  // ==================== KIOSKS & REFILL DISPATCH ====================

  public getKiosks(): KioskRecord[] {
    const rows = this.db.prepare(`SELECT * FROM kiosks ORDER BY id ASC`).all() as any[];
    return rows.map((k) => ({
      id: k.id,
      location: k.location,
      ward: k.ward,
      greenBagStock: k.green_bag_stock,
      blueBagStock: k.blue_bag_stock,
      binFillPct: k.bin_fill_pct,
      online: Boolean(k.online),
      lastSync: k.last_sync,
    }));
  }

  public updateKioskStatus(
    id: string,
    updates: { online?: boolean; bagStockChange?: number; binFillPct?: number; workerName?: string }
  ): KioskRecord | null {
    const now = new Date().toISOString();
    const res = this.runTransaction(() => {
      const k = this.db.prepare(`SELECT * FROM kiosks WHERE id = ?`).get(id) as any;
      if (!k) return null;

      const online = updates.online !== undefined ? (updates.online ? 1 : 0) : k.online;
      const green =
        updates.bagStockChange !== undefined
          ? Math.max(0, k.green_bag_stock + updates.bagStockChange)
          : k.green_bag_stock;
      const blue =
        updates.bagStockChange !== undefined
          ? Math.max(0, k.blue_bag_stock + updates.bagStockChange)
          : k.blue_bag_stock;
      const fill = updates.binFillPct !== undefined ? Math.max(0, Math.min(100, updates.binFillPct)) : k.bin_fill_pct;

      this.db
        .prepare(
          `UPDATE kiosks SET online = ?, green_bag_stock = ?, blue_bag_stock = ?, bin_fill_pct = ?, last_sync = 'Just now', updated_at = ? WHERE id = ?`
        )
        .run(online, green, blue, fill, now, id);

      if (green < 40 || blue < 40) {
        const existingAlert = this.db
          .prepare(`SELECT id FROM notifications WHERE recipient_role = 'admin' AND link_id = ? AND read = 0 LIMIT 1`)
          .get(id);
        if (!existingAlert) {
          this.insertNotificationInternal({
            recipientRole: 'admin',
            type: 'alert',
            title: `⚠️ Kiosk Bag Roll Depletion Alert: ${id}`,
            message: `${k.location} (${k.ward}) has only ${green} Green and ${blue} Blue rolls left. Alert a field worker to refill.`,
            timestamp: now,
            read: false,
            linkId: id,
          });
        }
      } else {
        // Resolve active refill tasks for this kiosk
        const openRefills = this.db
          .prepare(`SELECT * FROM complaints WHERE category = 'Damaged / Missing Bag Rolls' AND title LIKE ? AND status != 'resolved'`)
          .all(`%${id}%`) as any[];
        for (const taskRow of openRefills) {
          const logs = sanitizeJson<ComplaintUpdate[]>(taskRow.updates_json, []);
          logs.push({
            id: `UPD-${Date.now()}`,
            timestamp: now,
            authorRole: 'worker',
            authorName: updates.workerName || taskRow.assigned_worker_name || 'Field Attendant',
            message: `Kiosk dispenser restocked. Current stock: ${green} Green / ${blue} Blue rolls.`,
          });
          this.db
            .prepare(`UPDATE complaints SET status = 'resolved', updates_json = ?, updated_at = ? WHERE id = ?`)
            .run(JSON.stringify(logs), now, taskRow.id);
        }
      }

      const updated = this.db.prepare(`SELECT * FROM kiosks WHERE id = ?`).get(id) as any;
      return {
        kiosk: {
          id: updated.id,
          location: updated.location,
          ward: updated.ward,
          greenBagStock: updated.green_bag_stock,
          blueBagStock: updated.blue_bag_stock,
          binFillPct: updated.bin_fill_pct,
          online: Boolean(updated.online),
          lastSync: updated.last_sync,
        } as KioskRecord,
        revision: this.getOrBumpRevision(true),
      };
    });

    if (!res) return null;

    eventHub.emitScopedEvent({
      eventType: 'kiosk_updated',
      revision: res.revision,
      notifyWorkers: true,
      recordId: id,
      summary: `Kiosk ${id} updated`,
    });

    return res.kiosk;
  }

  public dispatchWorkerToRefillKiosk(params: {
    kioskId: string;
    workerId: string;
    adminNotes?: string;
  }): { success: boolean; complaintId?: string; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction(() => {
      const kiosk = this.db.prepare(`SELECT * FROM kiosks WHERE id = ?`).get(params.kioskId) as any;
      if (!kiosk) return { success: false as const, error: 'Kiosk not found' };
      const worker = this.db.prepare(`SELECT * FROM workers WHERE id = ?`).get(params.workerId) as any;
      if (!worker) return { success: false as const, error: 'Worker not found' };

      const countRow = this.db.prepare(`SELECT COUNT(*) as c FROM complaints`).get() as { c: number };
      const complaintId = `CMP-2026-${String(82 + countRow.c).padStart(3, '0')}`;
      const updates: ComplaintUpdate[] = [
        {
          id: `UPD-${Date.now()}-1`,
          timestamp: now,
          authorRole: 'admin',
          authorName: 'Municipal Administrator',
          message: `Automated alert: Low bag roll stock at ${kiosk.id}. Dispatched ${worker.name} for refill.`,
        },
      ];

      this.db
        .prepare(
          `INSERT INTO complaints (
            id, resident_id, resident_name, resident_phone, resident_address, ward, category,
            title, description, priority, status, created_at, updated_at,
            assigned_worker_id, assigned_worker_name, assigned_at, worker_notes, updates_json
          ) VALUES (?, 'ADMIN-SYS', 'Municipal Administrator', '+91 80 2266 0000', ?, ?, 'Damaged / Missing Bag Rolls', ?, ?, 'urgent', 'in_progress', ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          complaintId,
          `${kiosk.location}, ${kiosk.ward}`,
          kiosk.ward,
          `Emergency Bag Roll Refill: ${kiosk.id} (${kiosk.location})`,
          `Bags inside dispenser are depleted (${kiosk.green_bag_stock} Green, ${kiosk.blue_bag_stock} Blue left). Refill +50 rolls.${params.adminNotes ? ` Note: ${params.adminNotes}` : ''}`,
          now,
          now,
          worker.id,
          worker.name,
          now,
          `Refill order issued by Municipal Admin. Assigned to ${worker.name}.`,
          JSON.stringify(updates)
        );

      this.db
        .prepare(`UPDATE workers SET assigned_tasks_count = assigned_tasks_count + 1, updated_at = ? WHERE id = ?`)
        .run(now, worker.id);

      this.insertNotificationInternal({
        recipientRole: 'worker',
        recipientId: worker.id,
        type: 'complaint_assigned',
        title: `🚨 Urgent Task: Restock Bag Rolls at ${kiosk.id}`,
        message: `Dispenser bags are depleted at ${kiosk.location} (${kiosk.ward}). Please load 50 rolls immediately.`,
        timestamp: now,
        read: false,
        linkId: complaintId,
      });

      this.insertNotificationInternal({
        recipientRole: 'admin',
        type: 'status_updated',
        title: `Worker Dispatched: ${worker.name} → ${kiosk.id}`,
        message: `Refill order ${complaintId} dispatched to ${worker.name}.`,
        timestamp: now,
        read: false,
        linkId: complaintId,
      });

      return { success: true as const, complaintId, workerId: worker.id as string, revision: this.getOrBumpRevision(true) };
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

  // ==================== PICKUPS & FLAGGED BAGS ====================

  public updatePickup(id: string, status: string): PickupTask | null {
    const now = new Date().toISOString();
    const res = this.runTransaction(() => {
      const info = this.db.prepare(`UPDATE pickups SET status = ?, updated_at = ? WHERE id = ?`).run(status, now, id);
      if (info.changes === 0) return null;
      const p = this.db.prepare(`SELECT * FROM pickups WHERE id = ?`).get(id) as any;
      return {
        pickup: {
          id: p.id,
          household: p.household,
          address: p.address,
          ward: p.ward,
          greenBags: p.green_bags,
          blueBags: p.blue_bags,
          estWeightKg: p.est_weight_kg,
          commissionInr: p.commission_inr,
          timeSlot: p.time_slot,
          status: p.status,
        } as PickupTask,
        revision: this.getOrBumpRevision(true),
      };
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
    const now = new Date().toISOString();
    const res = this.runTransaction(() => {
      const info = this.db
        .prepare(`UPDATE flagged_bags SET review_status = ?, updated_at = ? WHERE id = ?`)
        .run(decision, now, bagId);
      if (info.changes === 0) return null;
      const b = this.db.prepare(`SELECT * FROM flagged_bags WHERE id = ?`).get(bagId) as any;
      return {
        bag: {
          id: b.id,
          bagCode: b.bag_code,
          residentName: b.resident_name,
          kioskId: b.kiosk_id,
          bagColor: b.bag_color,
          weightKg: b.weight_kg,
          aiPurityPct: b.ai_purity_pct,
          reasonEn: b.reason_en,
          reasonHi: b.reason_hi,
          timestamp: b.timestamp,
          reviewStatus: b.review_status,
        } as FlaggedBagRecord,
        revision: this.getOrBumpRevision(true),
      };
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

  // ==================== POINTS, VERIFICATIONS, CERTIFICATES & REWARDS ====================

  public updateSinglePointRule(activity: RecyclingActivityType, pointsPerUnit: number): PointsRuleConfig[] {
    const now = new Date().toISOString();
    const rev = this.runTransaction(() => {
      this.db
        .prepare(`UPDATE points_config SET points_per_unit = ?, updated_at = ? WHERE activity = ?`)
        .run(Math.max(1, Math.round(pointsPerUnit)), now, activity);
      return this.getOrBumpRevision(true);
    });
    eventHub.emitScopedEvent({
      eventType: 'points_updated',
      revision: rev,
      publicLeaderboardRefresh: true,
      recordId: activity,
      summary: `Points rule updated for ${activity}`,
    });
    return (this.db.prepare(`SELECT * FROM points_config`).all() as any[]).map((r) => ({
      activity: r.activity,
      labelEn: r.label_en,
      labelHi: r.label_hi,
      unit: r.unit,
      pointsPerUnit: r.points_per_unit,
      description: r.description,
    }));
  }

  public getVerifications(residentId?: string): RecyclingVerificationRecord[] {
    const rows = residentId
      ? (this.db.prepare(`SELECT * FROM verifications WHERE resident_id = ? ORDER BY timestamp DESC`).all(residentId) as any[])
      : (this.db.prepare(`SELECT * FROM verifications ORDER BY timestamp DESC`).all() as any[]);
    return rows.map((v) => ({
      id: v.id,
      residentId: v.resident_id,
      residentName: v.resident_name,
      society: v.society,
      flatNumber: v.flat_number,
      verifiedByWorkerId: v.verified_by_worker_id,
      verifiedByWorkerName: v.verified_by_worker_name,
      verifiedByRole: v.verified_by_role,
      timestamp: v.timestamp,
      activity: v.activity,
      weightKg: v.weight_kg ?? undefined,
      pointsAwarded: v.points_awarded,
      notes: v.notes || undefined,
      proofPhoto: v.proof_photo || undefined,
    }));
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
    const res = this.runTransaction(() => {
      if (params.idempotencyKey) {
        const existing = this.db
          .prepare(`SELECT * FROM verifications WHERE idempotency_key = ?`)
          .get(params.idempotencyKey) as any;
        if (existing) {
          return {
            success: true as const,
            deduplicated: true,
            pointsAwarded: existing.points_awarded as number,
            record: this.getVerifications(existing.resident_id).find((x) => x.id === existing.id)!,
            revision: this.getRevision(),
          };
        }
      }

      const resident = this.db.prepare(`SELECT * FROM residents WHERE id = ?`).get(params.residentId) as any;
      if (!resident) {
        return { success: false as const, pointsAwarded: 0, error: 'Resident not found.' };
      }

      const rule = this.db
        .prepare(`SELECT * FROM points_config WHERE activity = ?`)
        .get(params.activity) as any;
      const rate = rule ? Number(rule.points_per_unit) : 10;
      const pointsAwarded =
        rule?.unit === 'kg'
          ? Math.round((params.weightKg && params.weightKg > 0 ? params.weightKg : 1) * rate)
          : rate;

      const addedKg = params.weightKg && params.weightKg > 0 ? params.weightKg : 0;
      const newTotalKg = Number((resident.total_kg_recycled + addedKg).toFixed(1));

      this.db
        .prepare(
          `UPDATE residents
           SET points_weekly = points_weekly + ?,
               points_monthly = points_monthly + ?,
               points_annual = points_annual + ?,
               points_all_time = points_all_time + ?,
               total_kg_recycled = ?,
               version = version + 1,
               updated_at = ?
           WHERE id = ?`
        )
        .run(pointsAwarded, pointsAwarded, pointsAwarded, pointsAwarded, newTotalKg, now, resident.id);

      const id = `VERIF-${Date.now()}-${crypto.randomInt(100, 999)}`;
      this.db
        .prepare(
          `INSERT INTO verifications (
            id, resident_id, resident_name, society, flat_number, verified_by_worker_id,
            verified_by_worker_name, verified_by_role, timestamp, activity, weight_kg, points_awarded, notes, proof_photo, idempotency_key
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'admin', ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          resident.id,
          resident.name,
          resident.society,
          resident.apartment,
          params.workerId,
          params.workerName,
          now,
          params.activity,
          params.weightKg ?? null,
          pointsAwarded,
          params.notes || null,
          params.proofPhoto || null,
          params.idempotencyKey || null
        );

      const actLabel = rule?.label_en || params.activity;
      this.insertNotificationInternal({
        recipientRole: 'resident',
        recipientId: resident.id,
        type: 'points_credited',
        title: `🌟 +${pointsAwarded} Recycling Points Credited!`,
        message: `${params.workerName} verified ${params.weightKg ? `${params.weightKg} kg of ` : ''}${actLabel}. Your rank has updated!`,
        timestamp: now,
        read: false,
        linkId: id,
      });

      const created = this.getVerifications(resident.id).find((x) => x.id === id)!;
      return {
        success: true as const,
        deduplicated: false,
        pointsAwarded,
        record: created,
        revision: this.getOrBumpRevision(true),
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

  public getCertificates(recipientId?: string): CertificateRecord[] {
    const rows = recipientId
      ? (this.db.prepare(`SELECT * FROM certificates WHERE recipient_id = ? ORDER BY issued_date DESC`).all(recipientId) as any[])
      : (this.db.prepare(`SELECT * FROM certificates ORDER BY issued_date DESC`).all() as any[]);
    return rows.map((c) => ({
      id: c.id,
      recipientId: c.recipient_id,
      recipientName: c.recipient_name,
      society: c.society,
      periodType: c.period_type,
      title: c.title,
      description: c.description,
      period: c.period,
      issuedDate: c.issued_date,
      verifiedBy: c.verified_by,
      totalKgRecycled: c.total_kg_recycled,
      totalPointsEarned: c.total_points_earned,
      certificateNumber: c.certificate_number,
      badgeType: c.badge_type,
    }));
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
    const res = this.runTransaction(() => {
      const resident = this.db.prepare(`SELECT * FROM residents WHERE id = ?`).get(data.recipientId) as any;
      if (!resident) return null;

      const id = `CERT-${Date.now()}-${crypto.randomInt(100, 999)}`;
      const certNum = `ECL-${data.periodType.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-6)}`;
      const cert: CertificateRecord = {
        id,
        recipientId: resident.id,
        recipientName: resident.name,
        society: resident.society,
        periodType: data.periodType,
        title: data.title,
        description: data.description,
        period: data.period,
        issuedDate: now,
        verifiedBy: data.verifiedBy,
        totalKgRecycled: resident.total_kg_recycled,
        totalPointsEarned: resident.points_all_time,
        certificateNumber: certNum,
        badgeType: data.badgeType || 'gold',
      };

      this.db
        .prepare(
          `INSERT INTO certificates (
            id, recipient_id, recipient_name, society, period_type, title, description,
            period, issued_date, verified_by, total_kg_recycled, total_points_earned, certificate_number, badge_type
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          cert.id,
          cert.recipientId,
          cert.recipientName,
          cert.society,
          cert.periodType,
          cert.title,
          cert.description,
          cert.period,
          cert.issuedDate,
          cert.verifiedBy,
          cert.totalKgRecycled,
          cert.totalPointsEarned,
          cert.certificateNumber,
          cert.badgeType
        );

      this.insertNotificationInternal({
        recipientRole: 'resident',
        recipientId: resident.id,
        type: 'certificate_issued',
        title: '🏆 New Certificate of Appreciation Awarded!',
        message: `Congratulations! You received "${cert.title}" for ${cert.period}.`,
        timestamp: now,
        read: false,
        linkId: cert.id,
      });

      return { cert, revision: this.getOrBumpRevision(true) };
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

  public getRedemptions(residentId?: string): RewardRedemption[] {
    const rows = residentId
      ? (this.db.prepare(`SELECT * FROM redemptions WHERE resident_id = ? ORDER BY timestamp DESC`).all(residentId) as any[])
      : (this.db.prepare(`SELECT * FROM redemptions ORDER BY timestamp DESC`).all() as any[]);
    return rows.map((r) => ({
      id: r.id,
      residentId: r.resident_id,
      residentName: r.resident_name,
      rewardId: r.reward_id,
      rewardTitle: r.reward_title,
      pointsSpent: r.points_spent,
      redemptionCode: r.redemption_code,
      status: r.status,
      timestamp: r.timestamp,
    }));
  }

  public redeemReward(params: {
    residentId: string;
    rewardId: string;
    idempotencyKey?: string;
  }): { success: boolean; redemption?: RewardRedemption; error?: string } {
    const now = new Date().toISOString();
    const res = this.runTransaction(() => {
      if (params.idempotencyKey) {
        const existing = this.db
          .prepare(`SELECT * FROM redemptions WHERE idempotency_key = ?`)
          .get(params.idempotencyKey) as any;
        if (existing) {
          return {
            success: true as const,
            deduplicated: true,
            redemption: {
              id: existing.id,
              residentId: existing.resident_id,
              residentName: existing.resident_name,
              rewardId: existing.reward_id,
              rewardTitle: existing.reward_title,
              pointsSpent: existing.points_spent,
              redemptionCode: existing.redemption_code,
              status: existing.status,
              timestamp: existing.timestamp,
            } as RewardRedemption,
            revision: this.getRevision(),
          };
        }
      }

      const resident = this.db.prepare(`SELECT * FROM residents WHERE id = ?`).get(params.residentId) as any;
      if (!resident) return { success: false as const, error: 'Resident profile not found.' };
      const reward = this.db.prepare(`SELECT * FROM rewards WHERE id = ?`).get(params.rewardId) as any;
      if (!reward) return { success: false as const, error: 'Selected reward not found.' };
      if (reward.available_stock <= 0) {
        return { success: false as const, error: 'Reward item is currently out of stock.' };
      }
      if (resident.points_all_time < reward.points_cost) {
        return {
          success: false as const,
          error: `Insufficient recycling points. Need ${reward.points_cost}, have ${resident.points_all_time}.`,
        };
      }

      const resUpd = this.db
        .prepare(
          `UPDATE residents SET points_all_time = points_all_time - ?, version = version + 1, updated_at = ?
           WHERE id = ? AND points_all_time >= ?`
        )
        .run(reward.points_cost, now, resident.id, reward.points_cost);
      const rwdUpd = this.db
        .prepare(`UPDATE rewards SET available_stock = available_stock - 1 WHERE id = ? AND available_stock >= 1`)
        .run(reward.id);

      if (resUpd.changes !== 1 || rwdUpd.changes !== 1) {
        return { success: false as const, error: 'Reward redemption conflict; please retry.' };
      }

      const code = `ECL-${String(reward.category).toUpperCase().slice(0, 3)}-${crypto.randomInt(10000, 99999)}`;
      const id = `RED-${Date.now()}-${crypto.randomInt(100, 999)}`;
      const redemption: RewardRedemption = {
        id,
        residentId: resident.id,
        residentName: resident.name,
        rewardId: reward.id,
        rewardTitle: reward.title,
        pointsSpent: reward.points_cost,
        redemptionCode: code,
        status: 'active',
        timestamp: now,
      };

      this.db
        .prepare(
          `INSERT INTO redemptions (id, resident_id, resident_name, reward_id, reward_title, points_spent, redemption_code, status, timestamp, idempotency_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
        )
        .run(
          redemption.id,
          redemption.residentId,
          redemption.residentName,
          redemption.rewardId,
          redemption.rewardTitle,
          redemption.pointsSpent,
          redemption.redemptionCode,
          redemption.timestamp,
          params.idempotencyKey || null
        );

      this.insertNotificationInternal({
        recipientRole: 'resident',
        recipientId: resident.id,
        type: 'reward_redeemed',
        title: `🎁 Reward Claimed: ${reward.title}`,
        message: `Use code ${code} to claim your reward. ${reward.points_cost} points deducted.`,
        timestamp: now,
        read: false,
        linkId: redemption.id,
      });

      return { success: true as const, deduplicated: false, redemption, revision: this.getOrBumpRevision(true) };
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

  private insertNotificationInternal(n: Omit<AppNotification, 'id'> & { id?: string }): AppNotification {
    const notif: AppNotification = {
      id: n.id || `NOTIF-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      ...n,
    };
    this.db
      .prepare(
        `INSERT INTO notifications (id, recipient_role, recipient_id, title, message, timestamp, read, type, link_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        notif.id,
        notif.recipientRole,
        notif.recipientId || null,
        notif.title,
        notif.message,
        notif.timestamp,
        notif.read ? 1 : 0,
        notif.type,
        notif.linkId || null
      );
    return notif;
  }

  public getNotifications(role?: string, userId?: string): AppNotification[] {
    const rows = this.db.prepare(`SELECT * FROM notifications ORDER BY timestamp DESC`).all() as any[];
    return rows
      .filter((n) => {
        if (!role) return true;
        if (n.recipient_role !== role) return false;
        if (userId && n.recipient_id && n.recipient_id !== userId) return false;
        return true;
      })
      .map((n) => ({
        id: n.id,
        recipientRole: n.recipient_role,
        recipientId: n.recipient_id || undefined,
        title: n.title,
        message: n.message,
        timestamp: n.timestamp,
        read: Boolean(n.read),
        type: n.type,
        linkId: n.link_id || undefined,
      }));
  }

  public markNotificationAsRead(id: string, user: AuthUser): boolean {
    const res = this.runTransaction(() => {
      const row = this.db.prepare(`SELECT * FROM notifications WHERE id = ?`).get(id) as any;
      if (!row) return { ok: false };
      if (user.role !== 'admin') {
        if (row.recipient_role !== user.role) return { ok: false };
        if (row.recipient_id && row.recipient_id !== user.id) return { ok: false };
      }
      this.db.prepare(`UPDATE notifications SET read = 1 WHERE id = ?`).run(id);
      return { ok: true, revision: this.getOrBumpRevision(true) };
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
    const rev = this.runTransaction(() => {
      this.db
        .prepare(
          `UPDATE notifications SET read = 1
           WHERE recipient_role = ? AND (recipient_id IS NULL OR recipient_id = ?)`
        )
        .run(user.role, user.id);
      return this.getOrBumpRevision(true);
    });
    eventHub.emitScopedEvent({
      eventType: 'notification_updated',
      revision: rev,
      ownerUserId: user.id,
    });
  }

  // ==================== ADMIN RESET TO DEMO DEFAULTS ====================

  public resetToDemoDefaults(): void {
    this.runTransaction(() => {
      this.db.exec(`
        DELETE FROM redemptions;
        DELETE FROM verifications;
        DELETE FROM certificates;
        DELETE FROM rewards;
        DELETE FROM points_config;
        DELETE FROM notifications;
        DELETE FROM flagged_bags;
        DELETE FROM kiosks;
        DELETE FROM pickups;
        DELETE FROM complaints;
        DELETE FROM payouts;
        DELETE FROM residents;
        DELETE FROM workers;
        DELETE FROM sessions;
        DELETE FROM users;
        DELETE FROM schema_migrations;
      `);
      // Also clear wallet_transactions temporarily? NO: audit trigger prevents deletion.
      // Only drop & recreate trigger during explicit admin demo reset if requested, OR insert reset note:
    });
    this.db.exec(`
      DROP TRIGGER IF EXISTS prevent_wallet_tx_delete;
      DELETE FROM wallet_transactions;
      CREATE TRIGGER prevent_wallet_tx_delete
      BEFORE DELETE ON wallet_transactions
      BEGIN
        SELECT RAISE(ABORT, 'wallet_transactions ledger rows are immutable');
      END;
    `);
    this.seedIfEmpty();
    const rev = this.getOrBumpRevision(true);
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
