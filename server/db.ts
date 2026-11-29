import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AppNotification,
  CertificateRecord,
  Complaint,
  FlaggedBagRecord,
  KioskRecord,
  PayoutRecord,
  PickupTask,
  PointsRuleConfig,
  RecyclingVerificationRecord,
  RedeemableReward,
  ResidentProfile,
  RewardRedemption,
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
  INITIAL_POINTS_CONFIG,
  INITIAL_REDEMPTIONS,
  INITIAL_RESIDENTS,
  INITIAL_REWARDS,
  INITIAL_VERIFICATIONS,
  INITIAL_WORKERS,
} from '../src/services/store';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

export interface DatabaseSchema {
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
}

class BackendDatabase {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.loadDatabase();
  }

  private getDefaultData(): DatabaseSchema {
    return {
      residents: INITIAL_RESIDENTS,
      workers: INITIAL_WORKERS,
      complaints: INITIAL_COMPLAINTS,
      pickups: WORKER_INITIAL_PICKUPS,
      kiosks: ADMIN_KIOSKS,
      flaggedBags: ADMIN_FLAGGED_BAGS,
      notifications: INITIAL_NOTIFICATIONS,
      pointsConfig: INITIAL_POINTS_CONFIG,
      verifications: INITIAL_VERIFICATIONS,
      certificates: INITIAL_CERTIFICATES,
      rewards: INITIAL_REWARDS,
      redemptions: INITIAL_REDEMPTIONS,
      payouts: [
        {
          id: 'PAY-INIT-001',
          residentId: 'RES-1042',
          residentName: 'Priya Sharma',
          amount: 40.8,
          upiId: 'priya.sharma@okicici',
          utr: 'UPI20261118948102',
          authCode: 'AUTH-891024',
          status: 'completed',
          timestamp: '2026-11-18T10:30:00.000Z',
        },
      ],
    };
  }

  private loadDatabase(): DatabaseSchema {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const parsed = JSON.parse(raw);
        return {
          ...this.getDefaultData(),
          ...parsed,
        };
      }
    } catch (err) {
      console.warn('[Backend DB] Could not read db.json, using defaults:', err);
    }
    const initial = this.getDefaultData();
    this.persist(initial);
    return initial;
  }

  public persist(overrideData?: DatabaseSchema): void {
    const toSave = overrideData || this.data;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DB_FILE, JSON.stringify(toSave, null, 2), 'utf-8');
    } catch (err) {
      // In read-only serverless environments, log gracefully
      console.warn('[Backend DB] Could not write to filesystem:', err);
    }
  }

  public getAll(): DatabaseSchema {
    return this.data;
  }

  // ================= RESIDENTS =================
  public getResidents(): ResidentProfile[] {
    return this.data.residents;
  }

  public getResidentById(id: string): ResidentProfile | undefined {
    return this.data.residents.find((r) => r.id === id);
  }

  public addResident(residentData: Partial<ResidentProfile>): ResidentProfile {
    const nextNum = 1000 + this.data.residents.length + 1;
    const name = residentData.name || 'New Resident';
    const fallbackUsername = name.toLowerCase().replace(/\s+/g, '') + nextNum;
    const newResident: ResidentProfile = {
      id: residentData.id || `RES-${nextNum}`,
      name,
      username: residentData.username || fallbackUsername,
      phone: residentData.phone || '+91 90000 00000',
      email: residentData.email || 'resident@example.com',
      address: residentData.address || 'Flat 101, Green Glen Apartments',
      ward: residentData.ward || 'Ward 14 (Indiranagar)',
      apartment: residentData.apartment || 'Green Glen Apt 101',
      society: residentData.society || 'Green Glen Apartments',
      avatarUrl: residentData.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      totalDeposits: 0,
      cleanStreak: 1,
      walletBalance: 0,
      lifetimeEarnings: 0,
      status: 'active',
      registeredDate: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
      pointsWeekly: 0,
      pointsMonthly: 0,
      pointsAnnual: 0,
      pointsAllTime: 0,
      totalKgRecycled: 0,
      badges: ['New Recycler'],
      ...residentData,
    };

    this.data.residents = [newResident, ...this.data.residents];
    this.persist();
    return newResident;
  }

  public updateResident(id: string, updates: Partial<ResidentProfile>): ResidentProfile | null {
    const index = this.data.residents.findIndex((r) => r.id === id);
    if (index === -1) return null;
    this.data.residents[index] = {
      ...this.data.residents[index],
      ...updates,
    };
    this.persist();
    return this.data.residents[index];
  }

  // ================= COMPLAINTS =================
  public getComplaints(): Complaint[] {
    return this.data.complaints;
  }

  public getComplaintById(id: string): Complaint | undefined {
    return this.data.complaints.find((c) => c.id === id);
  }

  public createComplaint(data: {
    id?: string;
    residentId: string;
    residentName: string;
    residentPhone: string;
    residentAddress: string;
    ward: string;
    category: any;
    title: string;
    description: string;
    priority?: any;
    photoUrl?: string;
    createdAt?: string;
    updatedAt?: string;
  }): Complaint {
    const count = this.data.complaints.length + 1;
    const now = new Date().toISOString();
    const newComplaint: Complaint = {
      id: data.id || `CMP-${2000 + count}`,
      residentId: data.residentId,
      residentName: data.residentName,
      residentPhone: data.residentPhone,
      residentAddress: data.residentAddress,
      ward: data.ward,
      category: data.category,
      title: data.title,
      description: data.description,
      priority: data.priority || 'medium',
      photoUrl: data.photoUrl,
      status: 'pending',
      createdAt: data.createdAt || now,
      updatedAt: data.updatedAt || now,
      updates: [
        {
          id: `UPD-${Date.now()}-1`,
          timestamp: now,
          authorRole: 'resident',
          authorName: data.residentName,
          message: 'Complaint logged into municipal waste management dispatch queue.',
        },
      ],
    };

    this.data.complaints = [newComplaint, ...this.data.complaints];

    // Create notification
    this.addNotification({
      recipientRole: 'admin',
      type: 'complaint_created',
      title: `New Issue: ${newComplaint.title}`,
      message: `Resident ${newComplaint.residentName} (${newComplaint.ward}) submitted complaint ${newComplaint.id}.`,
      timestamp: new Date().toISOString(),
      read: false,
    });

    this.persist();
    return newComplaint;
  }

  public updateComplaint(
    id: string,
    updates: Partial<Complaint> & { updateNote?: string; updatedBy?: string; authorRole?: any }
  ): Complaint | null {
    const index = this.data.complaints.findIndex((c) => c.id === id);
    if (index === -1) return null;

    const current = this.data.complaints[index];
    const newStatus = updates.status || current.status;
    const now = new Date().toISOString();

    let updateLogs = [...current.updates];
    if (updates.updateNote || updates.status || updates.completionProofPhoto) {
      updateLogs.push({
        id: `UPD-${Date.now()}`,
        timestamp: now,
        authorRole: updates.authorRole || 'worker',
        authorName: updates.updatedBy || 'Staff Worker',
        message: updates.updateNote || `Complaint status updated to ${newStatus}.`,
        attachmentUrl: updates.completionProofPhoto,
      });
    }

    const { updateNote, updatedBy, authorRole, ...cleanUpdates } = updates;

    this.data.complaints[index] = {
      ...current,
      ...cleanUpdates,
      updatedAt: now,
      updates: updateLogs,
    };

    // Notify resident
    this.addNotification({
      recipientRole: 'resident',
      recipientId: current.residentId,
      type: 'status_updated',
      title: `Complaint ${current.id} ${newStatus.toUpperCase()}`,
      message: updates.updateNote || `Your complaint status has been updated to ${newStatus}.`,
      timestamp: new Date().toISOString(),
      read: false,
    });

    this.persist();
    return this.data.complaints[index];
  }

  // ================= PAYOUTS / MONEY WITHDRAW =================
  public getPayouts(residentId?: string): PayoutRecord[] {
    if (residentId) {
      return this.data.payouts.filter((p) => p.residentId === residentId);
    }
    return this.data.payouts;
  }

  public processWithdrawal(params: {
    residentId: string;
    amount: number;
    upiId: string;
    utr?: string;
    authCode?: string;
  }): { success: boolean; error?: string; payout?: PayoutRecord; newBalance?: number } {
    const resident = this.getResidentById(params.residentId);
    if (!resident) {
      return { success: false, error: 'Resident not found' };
    }

    if (params.amount <= 0 || params.amount > resident.walletBalance) {
      return {
        success: false,
        error: `Invalid withdrawal amount. Available balance: ₹${resident.walletBalance.toFixed(2)}`,
      };
    }

    const newBalance = Number((resident.walletBalance - params.amount).toFixed(2));
    this.updateResident(params.residentId, { walletBalance: newBalance });

    const count = this.data.payouts.length + 1;
    const payout: PayoutRecord = {
      id: `PAY-${Date.now().toString().slice(-6)}-${count}`,
      residentId: resident.id,
      residentName: resident.name,
      amount: params.amount,
      upiId: params.upiId,
      utr: params.utr || `UPI${Date.now().toString().slice(-8)}${Math.floor(1000 + Math.random() * 9000)}`,
      authCode: params.authCode || `AUTH-${Math.floor(100000 + Math.random() * 900000)}`,
      status: 'completed',
      timestamp: new Date().toISOString(),
    };

    this.data.payouts = [payout, ...this.data.payouts];

    // Notification
    this.addNotification({
      recipientRole: 'resident',
      recipientId: resident.id,
      type: 'payout_processed',
      title: `UPI Payout Settled ₹${params.amount.toFixed(2)}`,
      message: `Direct IMPS transfer to ${params.upiId} verified. NPCI UTR: ${payout.utr}.`,
      timestamp: new Date().toISOString(),
      read: false,
    });

    this.persist();
    return { success: true, payout, newBalance };
  }

  // ================= NOTIFICATIONS =================
  public getNotifications(role?: string, residentId?: string): AppNotification[] {
    return this.data.notifications.filter((n) => {
      if (!role) return true;
      if (n.recipientRole !== role) return false;
      if (role === 'resident' && residentId && n.recipientId && n.recipientId !== residentId) {
        return false;
      }
      return true;
    });
  }

  public addNotification(notification: Omit<AppNotification, 'id'> & { id?: string }): AppNotification {
    const newNotif: AppNotification = {
      id: notification.id || `NOTIF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      ...notification,
    };
    this.data.notifications = [newNotif, ...this.data.notifications];
    this.persist();
    return newNotif;
  }

  public markNotificationAsRead(id: string): boolean {
    const notif = this.data.notifications.find((n) => n.id === id);
    if (!notif) return false;
    notif.read = true;
    this.persist();
    return true;
  }

  // ================= PICKUPS / WORKER TASKS =================
  public getPickups(): PickupTask[] {
    return this.data.pickups;
  }

  public updatePickup(id: string, updates: Partial<PickupTask>): PickupTask | null {
    const idx = this.data.pickups.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    this.data.pickups[idx] = {
      ...this.data.pickups[idx],
      ...updates,
    };
    this.persist();
    return this.data.pickups[idx];
  }
}

export const backendDb = new BackendDatabase();
