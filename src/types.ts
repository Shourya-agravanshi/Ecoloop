export type UserRole = 'resident' | 'worker' | 'admin';

export type PageId = 'resident' | 'worker' | 'admin' | 'ai-demo';

export type Language = 'en' | 'hi';

export type BagColor = 'green' | 'blue';

export type WorkerRoleType = 'Collection Partner' | 'Kiosk Attendant' | 'Material Handler';

export type PickupStatus = 'pending' | 'collected' | 'deposited';

export type PurityBandKey = 'full' | 'half' | 'low' | 'reject';

export interface DepositRecord {
  id: string;
  date: string;
  kioskName: string;
  bagColor: BagColor;
  weightKg: number;
  purityPct: number;
  band: PurityBandKey;
  rewardInr: number;
}

export interface PurityIssue {
  id: string;
  depositDate: string;
  bagColor: BagColor;
  wrongItemEn: string;
  wrongItemHi: string;
  feedbackEn: string;
  feedbackHi: string;
  correctBag: BagColor;
  purityDropPct: number;
}

export interface WeeklyPurityPoint {
  week: string;
  weekHi: string;
  purity: number;
  target: number;
}

export interface PickupTask {
  id: string;
  household: string;
  address: string;
  ward: string;
  greenBags: number;
  blueBags: number;
  estWeightKg: number;
  commissionInr: number;
  timeSlot: string;
  status: PickupStatus;
}

export interface WorkerWeeklyPoint {
  day: string;
  dayHi: string;
  kgCollected: number;
  earningsInr: number;
}

export interface AdminKpi {
  id: string;
  labelEn: string;
  labelHi: string;
  valueDisplay: string;
  targetDisplay: string;
  progressPct: number;
  metTarget: boolean;
  subtextEn: string;
  subtextHi: string;
}

export interface KioskRecord {
  id: string;
  location: string;
  ward: string;
  greenBagStock: number;
  blueBagStock: number;
  binFillPct: number;
  online: boolean;
  lastSync: string;
}

export interface FlaggedBagRecord {
  id: string;
  bagCode: string;
  residentName: string;
  kioskId: string;
  bagColor: BagColor;
  weightKg: number;
  aiPurityPct: number;
  reasonEn: string;
  reasonHi: string;
  timestamp: string;
  reviewStatus: 'awaiting' | 'approved_full' | 'confirmed_reduced' | 'rejected';
}

export interface DetectedItem {
  nameEn: string;
  nameHi: string;
  confidencePct: number;
  isCorrectForBag: boolean;
  noteEn: string;
  noteHi: string;
}

export interface SampleBagScenario {
  id: string;
  titleEn: string;
  titleHi: string;
  imageUrl: string;
  bagColor: BagColor;
  weightKg: number;
  purityPct: number;
  items: DetectedItem[];
}

export interface AuthUser {
  id: string;
  username: string;
  role: UserRole;
  name: string;
  avatar?: string;
  email?: string;
  phone?: string;
  token?: string;
  meta?: Record<string, any>;
}

export type ComplaintStatus = 'pending' | 'in_progress' | 'resolved' | 'rejected';
export type ComplaintPriority = 'low' | 'medium' | 'high' | 'urgent';
export type ComplaintCategory =
  | 'Missed Doorstep Pickup'
  | 'Kiosk Machine Offline / Full'
  | 'Damaged / Missing Bag Rolls'
  | 'Purity Score Dispute'
  | 'Illegal Dumping in Ward'
  | 'General Inquiry / Other';

export interface ComplaintUpdate {
  id: string;
  timestamp: string;
  authorRole: UserRole;
  authorName: string;
  message: string;
  attachmentUrl?: string;
}

export interface Complaint {
  id: string; // e.g. CMP-2026-001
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
  status: ComplaintStatus;
  createdAt: string;
  updatedAt: string;
  assignedWorkerId?: string;
  assignedWorkerName?: string;
  assignedAt?: string;
  workerNotes?: string;
  completionProofPhoto?: string;
  updates: ComplaintUpdate[];
}

export interface ResidentProfile {
  id: string;
  name: string;
  username: string;
  phone: string;
  email: string;
  address: string;
  ward: string;
  apartment: string;
  totalDeposits: number;
  cleanStreak: number;
  walletBalance: number;
  lifetimeEarnings: number;
  status: 'active' | 'suspended';
  registeredDate: string;
}

export interface WorkerProfile {
  id: string;
  name: string;
  username: string;
  phone: string;
  email: string;
  role: WorkerRoleType;
  zone: string;
  rating: number;
  status: 'active' | 'on_break' | 'offline';
  assignedTasksCount: number;
  completedTasksCount: number;
  weeklyCommission: number;
  registeredDate: string;
}

export interface AppNotification {
  id: string;
  recipientRole: UserRole;
  recipientId?: string;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  type: 'complaint_created' | 'complaint_assigned' | 'status_updated' | 'payout_processed' | 'alert';
  linkId?: string;
}
