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
  serviceRounds?: number;
  earningsInr?: number;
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

export type SecuritySeverity = 'critical' | 'warning' | 'informational';

export type SecurityAlertStatus = 'active' | 'acknowledged' | 'investigating' | 'resolved';

export type SecurityDetectionSource =
  | 'hardware_sensor'
  | 'backend_security'
  | 'network_monitor'
  | 'simulated_test';

export type SecurityThreatCategory =
  | 'enclosure_tamper'
  | 'abnormal_vibration'
  | 'physical_impact'
  | 'unauthorized_relocation'
  | 'power_disconnect'
  | 'sensor_tamper'
  | 'unusual_shutdown'
  | 'failed_auth_burst'
  | 'unauthorized_access'
  | 'suspicious_api_traffic'
  | 'unauthorized_config_change'
  | 'firmware_mismatch'
  | 'unauthorized_device_connection'
  | 'restricted_control_attempt'
  | 'machine_offline'
  | 'machine_reconnected'
  | 'authorized_maintenance';

export type MachineSecurityStatus =
  | 'normal'
  | 'warning'
  | 'inspection_required'
  | 'compromised'
  | 'offline';

export interface MachineSensorCapabilities {
  enclosureDoorSensor: boolean;
  vibrationSensor: boolean;
  impactSensor: boolean;
  powerMonitor: boolean;
  networkHeartbeat: boolean;
  deviceAuthRegistered: boolean;
  controllerLogs: boolean;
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
  name?: string;
  lastActivityAt?: string;
  securityStatus?: MachineSecurityStatus;
  remoteControlsRestricted?: boolean;
  requiresManualInspection?: boolean;
  firmwareVersion?: string;
  sensorCapabilities?: MachineSensorCapabilities;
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
  materialCategory?: string;
  estimatedSharePct?: number;
  segmentRegion?: string;
}

export interface AiBagAnalysisResult {
  analysisId: string;
  modelUsed: string;
  provider: 'gemini' | 'ollama' | 'test_adapter';
  bagColor: BagColor;
  analyzedAt: string;
  imageMimeType: string;
  detectedItems: DetectedItem[];
  averageConfidencePct: number;
  purityPct: number;
  purityCategory: PurityCategory;
  estimatedCleanSharePct: number;
  estimatedContaminatedSharePct: number;
  weightMeasurementSource: 'measured_input' | 'visual_estimate_no_scale';
  totalWeightKg: number | null;
  acceptedWeightKg: number | null;
  contaminatedWeightKg: number | null;
  primaryWasteCategory: WasteMaterialCategory;
  ratePerKgInr: number;
  payoutBandLabel: string;
  payoutMultiplier: number;
  estimatedRewardInr: number | null;
  verificationStatus: 'awaiting_worker_verification';
  advisoryNote: string;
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
  | 'Kiosk Machine Offline / Full'
  | 'Community Bin Overflowing'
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
  society?: string;
  avatarUrl?: string;
  totalDeposits: number;
  cleanStreak: number;
  walletBalance: number;
  reservedBalance?: number;
  lifetimeEarnings: number;
  status: 'active' | 'suspended';
  registeredDate: string;
  // Gamification fields
  pointsWeekly: number;
  pointsMonthly: number;
  pointsAnnual: number;
  pointsAllTime: number;
  totalKgRecycled: number;
  badges: string[];
  privacyHideFlat?: boolean;
  version?: number;
  updatedAt?: string;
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
  monthlyStipend?: number;
  weeklyCommission?: number;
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
  type:
  | 'complaint_created'
  | 'complaint_assigned'
  | 'status_updated'
  | 'payout_processed'
  | 'alert'
  | 'points_credited'
  | 'certificate_issued'
  | 'reward_redeemed';
  linkId?: string;
}

// ==========================================
// Gamification & Rewards Types
// ==========================================

export type RecyclingActivityType =
  | 'plastic'
  | 'paper'
  | 'glass'
  | 'metal'
  | 'segregation'
  | 'cleanliness_drive'
  | 'campaign'
  | 'weekly_streak';

export interface PointsRuleConfig {
  activity: RecyclingActivityType;
  labelEn: string;
  labelHi: string;
  unit: 'kg' | 'event' | 'bonus';
  pointsPerUnit: number;
  description: string;
}

export interface RecyclingVerificationRecord {
  id: string; // e.g. VERIF-2026-001
  residentId: string;
  residentName: string;
  society: string;
  flatNumber: string;
  verifiedByWorkerId: string;
  verifiedByWorkerName: string;
  verifiedByRole: 'worker' | 'admin';
  timestamp: string; // ISO string
  activity: RecyclingActivityType;
  weightKg?: number;
  pointsAwarded: number;
  notes?: string;
  proofPhoto?: string;
}

export type LeaderboardPeriod = 'weekly' | 'monthly' | 'annual' | 'all_time';

export interface ScoringConfig {
  version: number;
  pointsPerKg: number;
  pointsPerVerifiedBag: number;
  highPurityMinPct: number;
  highPurityBonusMultiplier: number;
  mediumPurityMinPct: number;
  mediumPurityBonusMultiplier: number;
  streak5BonusPoints: number;
  streak10BonusPoints: number;
  cleanThresholdPct: number;
  enableWeightPoints: boolean;
  enableBagPoints: boolean;
  enablePurityBonus: boolean;
  enableConsistencyBonus: boolean;
  updatedAt?: string;
}

export interface ScoreBreakdown {
  acceptedWeightKg: number;
  verifiedBagsCount: number;
  cleanBagsCount: number;
  averagePurityPct: number;
  cleanStreak: number;
  weightPoints: number;
  bagPoints: number;
  purityBonusPoints: number;
  consistencyBonusPoints: number;
  adjustmentPoints: number;
  totalPoints: number;
}

export type PointsTransactionType =
  | 'bag_verified'
  | 'bag_reverified_delta'
  | 'bag_rejected_reversal'
  | 'admin_adjustment'
  | 'audit_recalculation';

export interface PointsTransactionRecord {
  id: string;
  residentId: string;
  bagId?: string;
  type: PointsTransactionType;
  weightPoints: number;
  bagPoints: number;
  purityBonusPoints: number;
  consistencyBonusPoints: number;
  adjustmentPoints: number;
  totalPoints: number;
  acceptedWeightKg: number;
  verifiedBagsDelta: number;
  cleanBagsDelta: number;
  bagPurityPct?: number;
  scoringConfigVersion: number;
  scoringConfigSnapshot: ScoringConfig;
  timestamp: string;
  createdAt: string;
  actorId: string;
  actorRole: UserRole | 'system';
  reason: string;
}

export interface LeaderboardEntry {
  rank: number;
  residentId: string;
  name: string;
  avatarUrl?: string;
  society: string;
  flatNumber: string;
  ward: string;
  points: number;
  totalKg: number;
  verifiedBags: number;
  cleanBags: number;
  averagePurityPct: number;
  weeklyStreak: number;
  scoreBreakdown: ScoreBreakdown;
  badges: string[];
  isCurrentUser?: boolean;
  pointsToNextRank?: number;
}

export type PeriodLeaderboards = Record<LeaderboardPeriod, LeaderboardEntry[]>;

export interface CertificateRecord {
  id: string; // e.g. CERT-2026-NOV-001
  recipientId: string;
  recipientName: string;
  society: string;
  periodType: 'monthly' | 'yearly' | 'special';
  title: string;
  description: string;
  period: string; // "November 2026" or "Year 2026"
  issuedDate: string;
  verifiedBy: string;
  totalKgRecycled: number;
  totalPointsEarned: number;
  certificateNumber: string;
  badgeType: 'gold' | 'silver' | 'bronze' | 'green';
}

export interface RedeemableReward {
  id: string;
  title: string;
  category: 'voucher' | 'product' | 'rebate' | 'service';
  description: string;
  pointsCost: number;
  inrValue: number;
  iconName: string;
  availableStock: number;
  sponsoredBy?: string;
}

export interface RewardRedemption {
  id: string;
  residentId: string;
  residentName: string;
  rewardId: string;
  rewardTitle: string;
  pointsSpent: number;
  redemptionCode: string;
  status: 'active' | 'used' | 'expired';
  timestamp: string;
}

export type WithdrawalStatus =
  | 'pending'
  | 'processing'
  | 'approved'
  | 'rejected'
  | 'failed'
  | 'completed';

export interface PayoutRecord {
  id: string; // e.g. PAY-2026-001
  residentId: string;
  residentName: string;
  amount: number;
  upiId: string;
  utr: string;
  authCode: string;
  status: WithdrawalStatus;
  idempotencyKey?: string;
  reviewedBy?: string;
  reviewerName?: string;
  reviewNote?: string;
  failureReason?: string;
  timestamp: string; // ISO creation time (kept for UI compatibility)
  createdAt?: string;
  updatedAt?: string;
  completedAt?: string;
}

export type WalletTransactionType =
  | 'withdrawal_reserve'
  | 'withdrawal_complete'
  | 'withdrawal_refund'
  | 'deposit_credit'
  | 'admin_adjustment';

export interface WalletTransactionRecord {
  id: string;
  residentId: string;
  type: WalletTransactionType;
  amount: number;
  previousBalance: number;
  resultingBalance: number;
  status: WithdrawalStatus | 'completed' | 'reversed';
  referenceId?: string;
  paymentRef?: string;
  idempotencyKey?: string;
  actorId: string;
  actorRole: UserRole | 'system' | 'gateway';
  reason?: string;
  createdAt: string;
  updatedAt: string;
}

export type SyncEventType =
  | 'wallet_balance_updated'
  | 'withdrawal_requested'
  | 'withdrawal_processing'
  | 'withdrawal_approved'
  | 'withdrawal_rejected'
  | 'withdrawal_failed'
  | 'withdrawal_completed'
  | 'profile_updated'
  | 'points_updated'
  | 'certificate_issued'
  | 'reward_redeemed'
  | 'complaint_created'
  | 'complaint_assigned'
  | 'complaint_status_updated'
  | 'task_status_updated'
  | 'kiosk_updated'
  | 'flagged_bag_updated'
  | 'bag_submitted'
  | 'bag_verified'
  | 'reward_config_updated'
  | 'scoring_config_updated'
  | 'points_adjusted'
  | 'security_alert_created'
  | 'security_alert_updated'
  | 'machine_security_updated'
  | 'worker_updated'
  | 'notification_updated'
  | 'system_reset';

export interface SyncEventPayload {
  eventId: string;
  eventType: SyncEventType;
  revision: number;
  userId?: string;
  targetRole?: UserRole;
  recordId?: string;
  timestamp: string;
  summary?: string;
  data?: Record<string, any>;
}

export interface SyncStateInfo {
  revision: number;
  connected: boolean;
  lastSyncAt: string | null;
  mode: 'realtime' | 'polling' | 'offline';
}

// ==========================================
// Complete Recycling Performance & Rewards
// ==========================================

export type WasteMaterialCategory =
  | 'plastic'
  | 'paper'
  | 'cardboard'
  | 'glass'
  | 'metal'
  | 'other';

export type BagSubmissionStatus = 'pending' | 'verified' | 'rejected';

export type PurityCategory = 'Excellent' | 'Good' | 'Average' | 'Poor';

export interface PayoutBandConfig {
  fullMinPct: number;
  fullMultiplier: number;
  reducedMinPct: number;
  reducedMultiplier: number;
  lowMinPct: number;
  lowMultiplier: number;
}

export interface BagClassificationRules {
  greenAllowed: string[];
  blueAllowed: string[];
}

export interface RecyclingRewardConfig {
  greenBagRateInrPerKg: number;
  blueBagRateInrPerKg: number;
  cleanThresholdPct: number;
  excellentThresholdPct: number;
  goodThresholdPct: number;
  averageThresholdPct: number;
  rewardEligibilityMinPurityPct: number;
  payoutBands?: PayoutBandConfig;
  classificationRules?: BagClassificationRules;
  perVerifiedBagInr: number;
  categoryRatesInrPerKg: Record<WasteMaterialCategory, number>;
  cleanBagBonusInr: number;
  streakMilestoneBonuses: Record<number, number>;
  consistencyMonthlyBagsTarget: number;
  consistencyBonusInr: number;
  updatedAt?: string;
}

export interface BagRewardBreakdown {
  ratePerKgInr?: number;
  qualityFactor?: number;
  bagRewardInr: number;
  weightRewardInr: number;
  purityBonusInr: number;
  streakBonusInr: number;
  totalRewardInr: number;
}

export interface RecyclingBagRecord {
  id: string;
  residentId: string;
  residentName: string;
  ward: string;
  kioskName: string;
  bagColor: BagColor;
  wasteCategory: WasteMaterialCategory;
  submittedWeightKg: number;
  measuredWeightKg?: number;
  acceptedWeightKg?: number;
  rejectedWeightKg?: number;
  purityPct?: number;
  purityCategory?: PurityCategory;
  isCleanBag?: boolean;
  status: BagSubmissionStatus;
  submittedAt: string;
  verifiedAt?: string;
  verifiedByWorkerId?: string;
  verifiedByWorkerName?: string;
  verificationNotes?: string;
  verificationPhoto?: string;
  rewardBreakdown?: BagRewardBreakdown;
  rewardCreditedAmount?: number;
  milestoneUnlocked?: number;
  idempotencyKey?: string;
  aiAnalysisId?: string;
  aiEstimatedPurityPct?: number;
  aiConfidencePct?: number;
  aiDetectedItems?: DetectedItem[];
  aiModelUsed?: string;
  isWeightVerifiedByScale?: boolean;
}

export interface ResidentPerformanceMetrics {
  // Purity
  currentBagPurityPct: number;
  currentBagPurityCategory: PurityCategory;
  monthlyAveragePurityPct: number;
  previousMonthAveragePurityPct: number;
  overallAveragePurityPct: number;
  purityDeltaPct: number;
  overallPurityCategory: PurityCategory;

  // Clean bag streak
  currentCleanStreak: number;
  longestCleanStreak: number;
  totalCleanBags: number;
  totalNonCleanBags: number;
  cleanBagSuccessPct: number;
  lastVerifiedCleanBagDate: string | null;
  unlockedMilestones: number[];

  // Bag counts
  totalBagsSubmitted: number;
  totalBagsVerified: number;
  totalBagsRejected: number;
  totalPendingBags: number;

  // Weights
  totalSubmittedWeightKg: number;
  totalAcceptedWeightKg: number;
  totalRejectedWeightKg: number;
  monthlyRecycledWeightKg: number;
  annualRecycledWeightKg: number;
  lifetimeRecycledWeightKg: number;
  categoryWeightsKg: Record<WasteMaterialCategory, number>;

  // Earnings breakdown
  greenBagEarningsInr: number;
  blueBagEarningsInr: number;
  bagBasedEarningsInr: number;
  weightBasedEarningsInr: number;
  purityBonusesInr: number;
  streakBonusesInr: number;
  pendingRewardsInr: number;
  totalWithdrawnInr: number;
  availableBalanceInr: number;
  lifetimeEarningsInr: number;

  // Chart series
  purityTrend: Array<{ label: string; purityPct: number; targetPct: number; bagId: string }>;
  monthlyWeightTrend: Array<{ month: string; acceptedKg: number; rejectedKg: number }>;
}

// ==========================================
// Machine Security & Tamper Monitoring
// ==========================================

export interface SecurityInvestigationNote {
  id: string;
  authorId: string;
  authorName: string;
  note: string;
  action: string;
  createdAt: string;
}

export interface SecurityAlertRecord {
  id: string;
  machineId: string;
  machineName: string;
  machineLocation: string;
  machineWard: string;
  threatType: SecurityThreatCategory;
  severity: SecuritySeverity;
  status: SecurityAlertStatus;
  source: SecurityDetectionSource;
  isSimulated: boolean;
  title: string;
  description: string;
  evidenceLog: string;
  machineStatusSnapshot: MachineSecurityStatus;
  detectedAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  assignedToId?: string;
  assignedToName?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  investigationNotes: SecurityInvestigationNote[];
}

export interface SecurityAuditLogEntry {
  id: string;
  alertId?: string;
  machineId?: string;
  actorId: string;
  actorName: string;
  action: string;
  details: string;
  createdAt: string;
}

export interface SecurityMonitorConfig {
  failedLoginThreshold: number;
  abnormalApiBurstThreshold: number;
  offlineTimeoutMinutes: number;
  vibrationThresholdG: number;
  enableAudioAlerts: boolean;
  enableEmailDigest: boolean;
  enableSmsCritical: boolean;
  alertEmailRecipient: string;
  alertSmsRecipient: string;
  autoRestrictControlsOnCritical: boolean;
  requireManualInspectionClearance: boolean;
  updatedAt?: string;
}
