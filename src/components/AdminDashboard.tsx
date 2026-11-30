import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck,
  Filter,
  History,
  IndianRupee,
  Layers,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Trophy,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  Scale,
  Sparkles,
  Gift,
  X,
  XCircle,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ADMIN_CONTAMINATION_SERIES,
  ADMIN_DIVERSION_SERIES,
  ADMIN_KPIS,
  ADMIN_PARTICIPATION_SERIES,
  ADMIN_RESALE_SERIES,
} from '../data/mockData';
import { TRANSLATIONS } from '../i18n';
import { store } from '../services/store';
import { RecyclingVerificationModal } from './RecyclingVerificationModal';
import { maskAddress, maskApartment, maskEmail, maskPhone } from '../utils/privacy';
import type {
  CertificateRecord,
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  FlaggedBagRecord,
  KioskRecord,
  Language,
  LeaderboardEntry,
  LeaderboardPeriod,
  PayoutRecord,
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
  WalletTransactionRecord,
  WithdrawalStatus,
  WorkerProfile,
  WorkerRoleType,
} from '../types';
import { AdminRecyclingPerformanceTab } from './AdminRecyclingPerformanceTab';
import { AdminScoringManagement } from './AdminScoringManagement';
import { AdminSecurityDashboard } from './AdminSecurityDashboard';

type AdminSubTab =
  | 'overview'
  | 'payouts'
  | 'complaints'
  | 'residents'
  | 'workers'
  | 'gamification'
  | 'performance'
  | 'security'
  | 'settings';

interface AdminDashboardProps {
  language: Language;
  darkMode: boolean;
  activeSubTab?: AdminSubTab;
  onSubTabChange?: (tab: AdminSubTab) => void;
}

function playCriticalSecurityChime(): void {
  try {
    const AudioCtx =
      typeof window !== 'undefined'
        ? (window.AudioContext || (window as any).webkitAudioContext)
        : null;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(0.08, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration);
    };
    playTone(880, 0, 0.16);
    playTone(660, 0.18, 0.22);
  } catch {
    // Ignore autoplay restriction or unsupported browser audio errors
  }
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  language,
  darkMode,
  activeSubTab: externalSubTab,
  onSubTabChange,
}) => {
  const t = TRANSLATIONS[language];
  const [internalTab, setInternalTab] = useState<AdminSubTab>('overview');
  const validTabs = [
    'overview',
    'payouts',
    'complaints',
    'residents',
    'workers',
    'gamification',
    'performance',
    'security',
    'settings',
  ] as const;
  const activeTab =
    externalSubTab && (validTabs as readonly string[]).includes(externalSubTab)
      ? externalSubTab
      : internalTab;

  const setActiveTab = (tab: AdminSubTab) => {
    setInternalTab(tab);
    if (onSubTabChange) onSubTabChange(tab);
  };

  // Live Store State
  const [residents, setResidents] = useState<ResidentProfile[]>(store.getResidents());
  const [workers, setWorkers] = useState<WorkerProfile[]>(store.getWorkers());
  const [complaints, setComplaints] = useState<Complaint[]>(store.getComplaints());
  const [kiosks, setKiosks] = useState<KioskRecord[]>(store.getKiosks());
  const [flaggedBags, setFlaggedBags] = useState<FlaggedBagRecord[]>(store.getFlaggedBags());
  const [payouts, setPayouts] = useState<PayoutRecord[]>(store.getPayouts());
  const [walletTransactions, setWalletTransactions] = useState<WalletTransactionRecord[]>(
    store.getWalletTransactions()
  );
  const [recyclingBags, setRecyclingBags] = useState<RecyclingBagRecord[]>(() => store.getRecyclingBags());
  const [rewardConfig, setRewardConfig] = useState<RecyclingRewardConfig>(() => store.getRewardConfig());
  const [scoringConfig, setScoringConfig] = useState<ScoringConfig>(() => store.getScoringConfig());
  const [pointsTransactions, setPointsTransactions] = useState<PointsTransactionRecord[]>(
    () => store.getPointsTransactions()
  );
  const [securityAlerts, setSecurityAlerts] = useState<SecurityAlertRecord[]>(
    () => store.getSecurityAlerts()
  );
  const [securityAuditLogs, setSecurityAuditLogs] = useState<SecurityAuditLogEntry[]>(
    () => store.getSecurityAuditLogs()
  );
  const [securityConfig, setSecurityConfig] = useState<SecurityMonitorConfig>(
    () => store.getSecurityConfig()
  );
  const [liveSecurityBanner, setLiveSecurityBanner] = useState<SecurityAlertRecord | null>(null);

  // Admin Payout Review / Adjustment State
  const [payoutStatusFilter, setPayoutStatusFilter] = useState<'all' | WithdrawalStatus>('all');
  const [rejectModalPayout, setRejectModalPayout] = useState<{
    payout: PayoutRecord;
    action: 'reject' | 'fail';
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [processingPayoutId, setProcessingPayoutId] = useState<string | null>(null);
  const [adjustResidentId, setAdjustResidentId] = useState<string>('RES-1042');
  const [adjustAmount, setAdjustAmount] = useState<string>('');
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);

  // Filter States
  const [kioskFilter, setKioskFilter] = useState<'all' | 'online' | 'offline'>('all');
  const [complaintStatusFilter, setComplaintStatusFilter] = useState<'all' | ComplaintStatus>('all');
  const [complaintSearch, setComplaintSearch] = useState('');

  // Privacy Protection Mode (Masks sensitive user personal info under DPDP compliance)
  const [privacyMaskEnabled, setPrivacyMaskEnabled] = useState<boolean>(true);

  // Modals & Drawers
  const [assignModalComplaint, setAssignModalComplaint] = useState<Complaint | null>(null);
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [assignPriority, setAssignPriority] = useState<ComplaintPriority>('medium');

  // Kiosk Bag Refill Dispatch Modal
  const [refillModalKiosk, setRefillModalKiosk] = useState<KioskRecord | null>(null);
  const [refillWorkerId, setRefillWorkerId] = useState('');
  const [refillAdminNotes, setRefillAdminNotes] = useState('');

  const [detailComplaint, setDetailComplaint] = useState<Complaint | null>(null);
  const [addCommentText, setAddCommentText] = useState('');

  // New Resident Modal
  const [showAddResidentModal, setShowAddResidentModal] = useState(false);
  const [newResidentForm, setNewResidentForm] = useState({
    name: '',
    username: '',
    phone: '',
    email: '',
    address: '',
    ward: 'Ward 14 (Indiranagar)',
    apartment: '',
  });

  // New Worker Modal
  const [showAddWorkerModal, setShowAddWorkerModal] = useState(false);
  const [newWorkerForm, setNewWorkerForm] = useState({
    name: '',
    username: '',
    phone: '',
    email: '',
    role: 'Collection Partner' as WorkerRoleType,
    zone: 'Indiranagar Zone (Ward 14)',
  });

  // Action alerts / feedback
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), 3500);
  };

  // Gamification & Points Configuration State
  const [pointsConfig, setPointsConfig] = useState<PointsRuleConfig[]>(store.getPointsConfig());
  const [editingRuleActivity, setEditingRuleActivity] = useState<RecyclingActivityType | null>(null);
  const [editingRulePoints, setEditingRulePoints] = useState<number>(20);
  const [certificates, setCertificates] = useState<CertificateRecord[]>(store.getAllCertificates());
  const [verifications, setVerifications] = useState<RecyclingVerificationRecord[]>(store.getVerifications());
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>(store.getRedemptions());
  const [adminLeaderboardPeriod, setAdminLeaderboardPeriod] = useState<LeaderboardPeriod>('monthly');
  const [adminLeaderboard, setAdminLeaderboard] = useState<LeaderboardEntry[]>(
    store.getLeaderboard('monthly')
  );

  // Issue Certificate Modal state
  const [showIssueCertModal, setShowIssueCertModal] = useState(false);
  const [issueCertForm, setIssueCertForm] = useState({
    recipientId: residents[0]?.id || 'RES-1042',
    periodType: 'monthly' as 'monthly' | 'yearly' | 'special',
    title: 'Star Recycler of the Month',
    description: 'Awarded for extraordinary dedication to residential waste segregation and recycling contributions.',
    period: 'November 2026',
    verifiedBy: 'Indiranagar Ward 14 Sustainability Board & BBMP',
    badgeType: 'gold' as 'gold' | 'silver' | 'bronze' | 'green',
  });

  const [showVerificationModal, setShowVerificationModal] = useState(false);

  const handleAdminVerify = async (data: {
    residentId: string;
    workerId: string;
    workerName: string;
    role: 'worker' | 'admin';
    activity: RecyclingActivityType;
    weightKg?: number;
    notes?: string;
  }) => {
    const res = await store.verifyContribution({
      ...data,
      role: 'admin',
    });
    if (res.success) {
      setVerifications(store.getVerifications());
      setResidents(store.getResidents());
      showToast(
        language === 'hi'
          ? `सफलतापूर्वक सत्यापित: +${res.pointsAwarded} अंक प्रदान किए गए`
          : `Contribution certified! +${res.pointsAwarded} pts awarded.`
      );
    } else {
      showToast(`⚠️ ${res.error || 'Verification failed'}`);
    }
    return res;
  };

  const handleUpdateRulePoints = async (activity: RecyclingActivityType, pts: number) => {
    await store.updateSinglePointRule(activity, pts);
    setPointsConfig(store.getPointsConfig());
    setEditingRuleActivity(null);
    showToast(`Updated point rate for ${activity} to ${pts} points.`);
  };

  const handleIssueCertificateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await store.issueCertificate(issueCertForm);
    setShowIssueCertModal(false);
    if (res.success && res.certificate) {
      showToast(`🏆 Official Certificate "${res.certificate.title}" conferred to ${res.certificate.recipientName}!`);
    } else {
      showToast(`⚠️ ${res.error || 'Failed to issue certificate'}`);
    }
  };

  const handlePayoutAction = async (
    payoutId: string,
    action: 'approve' | 'process' | 'complete',
    reason?: string
  ) => {
    if (processingPayoutId) return;
    setProcessingPayoutId(payoutId);
    try {
      const res = await store.adminTransitionWithdrawal(payoutId, action, reason);
      if (res.success) {
        showToast(`Withdrawal ${payoutId} updated to ${res.payout?.status}`);
      } else {
        showToast(`⚠️ ${res.error || 'Failed to update payout'}`);
      }
    } finally {
      setProcessingPayoutId(null);
    }
  };

  const handleConfirmRejectFail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalPayout || !rejectReason.trim() || processingPayoutId) return;
    setProcessingPayoutId(rejectModalPayout.payout.id);
    try {
      const res = await store.adminTransitionWithdrawal(
        rejectModalPayout.payout.id,
        rejectModalPayout.action,
        rejectReason.trim()
      );
      if (res.success) {
        showToast(
          `Withdrawal ${rejectModalPayout.payout.id} marked ${res.payout?.status} & ₹${rejectModalPayout.payout.amount.toFixed(2)} restored to resident wallet.`
        );
        setRejectModalPayout(null);
        setRejectReason('');
      } else {
        showToast(`⚠️ ${res.error || 'Action failed'}`);
      }
    } finally {
      setProcessingPayoutId(null);
    }
  };

  const handleAdjustWalletSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adjustSubmitting) return;
    const delta = Number(adjustAmount);
    if (!Number.isFinite(delta) || delta === 0 || !adjustReason.trim()) {
      showToast('⚠️ Enter a valid non-zero amount and mandatory audit reason.');
      return;
    }
    setAdjustSubmitting(true);
    try {
      const res = await store.adminAdjustWallet({
        residentId: adjustResidentId,
        amountDelta: delta,
        reason: adjustReason.trim(),
      });
      if (res.success) {
        setAdjustAmount('');
        setAdjustReason('');
        showToast(`Wallet adjusted cleanly. New balance: ₹${res.newBalance?.toFixed(2)}`);
      } else {
        showToast(`⚠️ ${res.error || 'Adjustment failed'}`);
      }
    } finally {
      setAdjustSubmitting(false);
    }
  };

  useEffect(() => {
    const syncLocal = () => {
      setResidents(store.getResidents());
      setWorkers(store.getWorkers());
      setComplaints(store.getComplaints());
      setKiosks(store.getKiosks());
      setFlaggedBags(store.getFlaggedBags());
      setPayouts(store.getPayouts());
      setWalletTransactions(store.getWalletTransactions());
      setPointsConfig(store.getPointsConfig());
      setCertificates(store.getAllCertificates());
      setVerifications(store.getVerifications());
      setRedemptions(store.getRedemptions());
      setAdminLeaderboard(store.getLeaderboard(adminLeaderboardPeriod));
      setRecyclingBags(store.getRecyclingBags());
      setRewardConfig(store.getRewardConfig());
      setScoringConfig(store.getScoringConfig());
      setPointsTransactions(store.getPointsTransactions());
      setSecurityAlerts(store.getSecurityAlerts());
      setSecurityAuditLogs(store.getSecurityAuditLogs());
      setSecurityConfig(store.getSecurityConfig());
    };
    syncLocal();
    store.syncWithBackend();
    const unsubscribe = store.subscribe(syncLocal);
    const unsubscribeEvents = store.subscribeEvents((evt) => {
      if (evt.eventType === 'security_alert_created') {
        const latest = store.getSecurityAlerts()[0];
        if (latest) {
          setLiveSecurityBanner(latest);
          if (latest.severity === 'critical' && store.getSecurityConfig().enableAudioAlerts) {
            playCriticalSecurityChime();
          }
          showToast(latest.title);
        }
      }
    });
    return () => {
      unsubscribe();
      unsubscribeEvents();
    };
  }, [adminLeaderboardPeriod]);

  // Summary Metrics
  const totalResidents = residents.length;
  const totalWorkers = workers.length;
  const totalComplaints = complaints.length;
  const pendingComplaints = complaints.filter((c) => c.status === 'pending').length;
  const resolvedComplaints = complaints.filter((c) => c.status === 'resolved').length;
  const inProgressComplaints = complaints.filter((c) => c.status === 'in_progress').length;
  const pendingPayoutsCount = payouts.filter((p) => p.status === 'pending' || p.status === 'approved' || p.status === 'processing').length;

  const handleReviewFlaggedBag = async (
    bagId: string,
    decision: 'approved_full' | 'confirmed_reduced' | 'rejected'
  ) => {
    await store.reviewFlaggedBag(bagId, decision);
    showToast(
      language === 'hi'
        ? `बैग समीक्षा अपडेट की गई: ${decision}`
        : `Flagged bag review updated: ${decision}`
    );
  };

  const handleOpenAssignModal = (complaint: Complaint) => {
    setAssignModalComplaint(complaint);
    setSelectedWorkerId(complaint.assignedWorkerId || workers[0]?.id || '');
    setAssignNotes(complaint.workerNotes || '');
    setAssignPriority(complaint.priority || 'medium');
  };

  const handleConfirmAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalComplaint || !selectedWorkerId) return;

    await store.assignComplaint(
      assignModalComplaint.id,
      selectedWorkerId,
      assignNotes.trim() || undefined,
      assignPriority
    );

    const workerObj = workers.find((w) => w.id === selectedWorkerId);
    showToast(
      language === 'hi'
        ? `शिकायत ${assignModalComplaint.id} ${workerObj?.name || selectedWorkerId} को सौंपी गई`
        : `Complaint ${assignModalComplaint.id} assigned to ${workerObj?.name || selectedWorkerId}`
    );
    setAssignModalComplaint(null);
  };

  const handleOpenRefillModal = (kiosk: KioskRecord) => {
    setRefillModalKiosk(kiosk);
    const matchedWorker =
      workers.find((w) => (kiosk.ward.includes('15') ? w.zone.includes('15') : w.zone.includes('14'))) ||
      workers[0];
    setRefillWorkerId(matchedWorker?.id || workers[0]?.id || '');
    setRefillAdminNotes(`Urgent dispenser restock: Remaining stock is ${kiosk.greenBagStock} Green / ${kiosk.blueBagStock} Blue rolls.`);
  };

  const handleConfirmRefillDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refillModalKiosk || !refillWorkerId) return;

    const res = await store.dispatchWorkerToRefillKiosk(
      refillModalKiosk.id,
      refillWorkerId,
      refillAdminNotes.trim() || undefined
    );

    if (res.success) {
      const workerObj = workers.find((w) => w.id === refillWorkerId);
      showToast(
        language === 'hi'
          ? `अलर्ट भेजा गया: ${workerObj?.name || refillWorkerId} को कियोस्क ${refillModalKiosk.id} रीफिल का कार्य सौंपा गया`
          : `Dispatch sent: ${workerObj?.name || 'Worker'} assigned to refill bags at ${refillModalKiosk.id}`
      );
      setRefillModalKiosk(null);
    } else {
      showToast(res.error || 'Failed to dispatch worker');
    }
  };

  const handleSimulateBagUsage = async (kioskId: string) => {
    await store.updateKioskStatus(kioskId, true, -15);
    showToast(
      language === 'hi'
        ? 'कियोस्क में 15 बैग उपयोग सिमुलेट किए गए'
        : 'Simulated 15 bags dispensed from kiosk'
    );
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailComplaint || !addCommentText.trim()) return;

    await store.addComplaintComment(
      detailComplaint.id,
      'admin',
      'Municipal Administrator',
      addCommentText.trim()
    );
    setAddCommentText('');
    setDetailComplaint(store.getComplaintById(detailComplaint.id) || null);
    showToast(language === 'hi' ? 'टिप्पणी जोड़ी गई' : 'Comment added to record');
  };

  const handleCreateResident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newResidentForm.name || !newResidentForm.phone) return;

    const res = await store.addResident({
      ...newResidentForm,
      totalDeposits: 0,
      cleanStreak: 0,
      walletBalance: 0,
      lifetimeEarnings: 0,
      status: 'active',
    });

    if (res.success) {
      setShowAddResidentModal(false);
      setNewResidentForm({
        name: '',
        username: '',
        phone: '',
        email: '',
        address: '',
        ward: 'Ward 14 (Indiranagar)',
        apartment: '',
      });
      showToast(language === 'hi' ? 'नया निवासी पंजीकृत हुआ' : 'New resident enrolled & synced');
    } else {
      showToast(`⚠️ ${res.error || 'Failed to register resident'}`);
    }
  };

  const handleCreateWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkerForm.name || !newWorkerForm.phone) return;

    const res = await store.addWorker({
      ...newWorkerForm,
      rating: 5.0,
      status: 'active',
      assignedTasksCount: 0,
      completedTasksCount: 0,
      monthlyStipend: 6500,
    });

    if (res.success) {
      setShowAddWorkerModal(false);
      setNewWorkerForm({
        name: '',
        username: '',
        phone: '',
        email: '',
        role: 'Kiosk Attendant',
        zone: 'Indiranagar Zone (Ward 14)',
      });
      showToast(language === 'hi' ? 'नया कार्यकर्ता पंजीकृत हुआ' : 'New worker registered & synced');
    } else {
      showToast(`⚠️ ${res.error || 'Failed to register worker'}`);
    }
  };

  const filteredComplaints = complaints.filter((c) => {
    if (complaintStatusFilter !== 'all' && c.status !== complaintStatusFilter) return false;
    if (complaintSearch.trim()) {
      const q = complaintSearch.toLowerCase();
      const matchId = c.id.toLowerCase().includes(q);
      const matchTitle = c.title.toLowerCase().includes(q);
      const matchResident = c.residentName.toLowerCase().includes(q);
      const matchWorker = (c.assignedWorkerName || '').toLowerCase().includes(q);
      const matchWard = c.ward.toLowerCase().includes(q);
      return matchId || matchTitle || matchResident || matchWorker || matchWard;
    }
    return true;
  });

  const filteredKiosks = kiosks.filter((k) => {
    if (kioskFilter === 'online') return k.online;
    if (kioskFilter === 'offline') return !k.online;
    return true;
  });

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';
  const axisTickColor = darkMode ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
    borderColor: darkMode ? '#1e293b' : '#e2e8f0',
    borderRadius: '12px',
    color: darkMode ? '#f8fafc' : '#0f172a',
    fontSize: '13px',
  };

  const priorityBadge = (p: ComplaintPriority) => {
    switch (p) {
      case 'urgent':
        return 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900';
      case 'high':
        return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900';
      case 'medium':
        return 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    }
  };

  const statusBadge = (s: ComplaintStatus) => {
    switch (s) {
      case 'resolved':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-[#2E7D32] dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Resolved</span>
          </span>
        );
      case 'in_progress':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#1565C0] dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300">
            <Clock className="h-3.5 w-3.5" />
            <span>In Progress</span>
          </span>
        );
      case 'pending':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Pending</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300">
            <XCircle className="h-3.5 w-3.5" />
            <span>Rejected</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {feedbackToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-2xl transition-all dark:bg-white dark:text-slate-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
          <span>{feedbackToast}</span>
        </div>
      )}

      {/* Live Real-Time SSE Security Alert Banner */}
      {liveSecurityBanner && (
        <div
          className={`eco-slide-in eco-card flex flex-col gap-3 rounded-2xl border p-4 shadow-md sm:flex-row sm:items-center sm:justify-between ${
            liveSecurityBanner.severity === 'critical'
              ? 'border-rose-300 border-l-4 border-l-rose-600 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-100'
              : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-100'
          }`}
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="text-xs">
              <div className="font-extrabold">{liveSecurityBanner.title}</div>
              <div className="mt-0.5 opacity-90">
                {liveSecurityBanner.machineId} · {liveSecurityBanner.machineLocation} · {liveSecurityBanner.description}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('security');
                setLiveSecurityBanner(null);
              }}
              className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
            >
              Inspect Now
            </button>
            <button
              type="button"
              onClick={() => setLiveSecurityBanner(null)}
              className="rounded-lg p-1 opacity-70 hover:opacity-100"
              aria-label="Dismiss security banner"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Header with Admin Badge */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Municipal Pilot Control</span>
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Bengaluru East · Ward 14 & 15
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {t.adminWelcome}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {t.adminSub}
          </p>
        </div>

        {/* Global Action / Privacy & Settings Quick Links */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrivacyMaskEnabled(!privacyMaskEnabled)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition shadow-2xs ${
              privacyMaskEnabled
                ? 'border-indigo-300 bg-indigo-50 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
            title="Toggle privacy protection for user phone, email, and exact residence address"
          >
            {privacyMaskEnabled ? (
              <>
                <EyeOff className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Privacy Mode: Active</span>
              </>
            ) : (
              <>
                <Eye className="h-4 w-4 text-slate-500" />
                <span>Privacy Mode: Off</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Settings className="h-4 w-4" />
            <span>System Data</span>
          </button>
        </div>
      </div>

      {/* 5 Core Top Overview Metric Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {/* Total Residents */}
        <div
          onClick={() => setActiveTab('residents')}
          className="eco-card cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs hover:border-[#2E7D32] dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Registered Residents</span>
            <Users className="h-4 w-4 text-[#2E7D32]" />
          </div>
          <div className="mt-2 font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
            {totalResidents}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            1,420 households enrolled
          </p>
        </div>

        {/* Total Workers */}
        <div
          onClick={() => setActiveTab('workers')}
          className="eco-card cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs hover:border-amber-500 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Field Staff & Workers</span>
            <Truck className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
            {totalWorkers}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Active in Ward 14 & 15
          </p>
        </div>

        {/* Total Complaints */}
        <div
          onClick={() => {
            setComplaintStatusFilter('all');
            setActiveTab('complaints');
          }}
          className="eco-card cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs hover:border-[#1565C0] dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Total Requests</span>
            <MessageSquare className="h-4 w-4 text-[#1565C0]" />
          </div>
          <div className="mt-2 font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
            {totalComplaints}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {inProgressComplaints} currently assigned
          </p>
        </div>

        {/* Pending Complaints */}
        <div
          onClick={() => {
            setComplaintStatusFilter('pending');
            setActiveTab('complaints');
          }}
          className="eco-card cursor-pointer rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs hover:border-amber-500 dark:border-amber-900/40 dark:bg-amber-950/20"
        >
          <div className="flex items-center justify-between text-amber-800 dark:text-amber-300">
            <span className="text-xs font-bold">Pending Actions</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono-num text-2xl font-extrabold text-amber-900 dark:text-amber-200">
            {pendingComplaints}
          </div>
          <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
            Requires worker dispatch
          </p>
        </div>

        {/* Resolved Complaints */}
        <div
          onClick={() => {
            setComplaintStatusFilter('resolved');
            setActiveTab('complaints');
          }}
          className="eco-card cursor-pointer rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs hover:border-emerald-500 dark:border-emerald-900/40 dark:bg-emerald-950/20"
        >
          <div className="flex items-center justify-between text-[#2E7D32] dark:text-emerald-300">
            <span className="text-xs font-bold">Resolved Requests</span>
            <CheckCircle2 className="h-4 w-4 text-[#2E7D32]" />
          </div>
          <div className="mt-2 font-mono-num text-2xl font-extrabold text-[#2E7D32] dark:text-emerald-200">
            {resolvedComplaints}
          </div>
          <p className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            {totalComplaints > 0 ? Math.round((resolvedComplaints / totalComplaints) * 100) : 100}% resolution rate
          </p>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <nav className="flex space-x-6 overflow-x-auto pb-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'overview'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>Pilot Overview & Kiosks</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('payouts')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'payouts'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Wallet className="h-4 w-4" />
            <span>Withdrawals & Ledger</span>
            {pendingPayoutsCount > 0 && (
              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                {pendingPayoutsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('complaints')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'complaints'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span>Complaints & Tasks</span>
            {pendingComplaints > 0 && (
              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                {pendingComplaints}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('residents')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'residents'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Manage Residents ({totalResidents})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('workers')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'workers'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Truck className="h-4 w-4" />
            <span>Manage Workers ({totalWorkers})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('gamification')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'gamification'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Trophy className="h-4 w-4 text-amber-500" />
            <span>Points & Leaderboards</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('performance')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'performance'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Award className="h-4 w-4 text-emerald-600" />
            <span>Recycling Performance</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'security'
                ? 'border-rose-600 text-rose-700 dark:border-rose-400 dark:text-rose-300'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            <span>Machine Security &amp; Alerts</span>
            {securityAlerts.filter((a) => a.status !== 'resolved').length > 0 && (
              <span className="rounded-full bg-rose-600 px-2 py-0.5 font-mono text-[10px] font-extrabold text-white">
                {securityAlerts.filter((a) => a.status !== 'resolved').length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'settings'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Settings className="h-4 w-4" />
            <span>Data & Controls</span>
          </button>
        </nav>
      </div>

      {/* ===================== TAB 1: OVERVIEW & PILOT CHARTS ===================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Pilot Target KPI Cards */}
          <section aria-label={t.kpiSectionTitle}>
            <h2 className="mb-3 font-display text-sm font-bold text-slate-600 dark:text-slate-300">
              {t.kpiSectionTitle}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {ADMIN_KPIS.map((kpi) => (
                <div
                  key={kpi.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {language === 'hi' ? kpi.labelHi : kpi.labelEn}
                    </p>
                    <p className="font-mono-num mt-2 text-3xl font-bold text-slate-900 dark:text-white">
                      {kpi.valueDisplay}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-[#2E7D32]"
                        style={{ width: `${Math.min(100, kpi.progressPct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono-num font-semibold text-[#2E7D32] dark:text-emerald-400">
                        {t.targetPrefix}: {kpi.targetDisplay}
                      </span>
                      <CheckCircle2
                        className="h-4 w-4 text-[#2E7D32] dark:text-emerald-400"
                        aria-label="Target met"
                      />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {language === 'hi' ? kpi.subtextHi : kpi.subtextEn}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 4 Charts Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* 1. Participation Over Weeks */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.chartParticipation}
                </h2>
                <span className="font-mono-num text-xs font-semibold text-[#2E7D32] dark:text-emerald-400">
                  {t.targetPrefix}: 40%
                </span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={ADMIN_PARTICIPATION_SERIES}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="week"
                      tick={{ fill: axisTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 60]}
                      tick={{ fill: axisTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v) => [`${v}%`, language === 'hi' ? 'भागीदारी' : 'Participation']}
                    />
                    <ReferenceLine
                      y={40}
                      stroke="#1565C0"
                      strokeDasharray="4 4"
                      label={{
                        value: '40%',
                        position: 'insideTopRight',
                        fill: darkMode ? '#60a5fa' : '#1565C0',
                        fontSize: 11,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="participation"
                      stroke="#2E7D32"
                      strokeWidth={2.5}
                      fill="#2E7D32"
                      fillOpacity={0.14}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* 2. Contamination Before vs After */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.chartContamination}
                </h2>
                <span className="font-mono-num text-xs font-semibold text-[#1565C0] dark:text-blue-400">
                  -54.2% avg
                </span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={ADMIN_CONTAMINATION_SERIES}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="ward"
                      tick={{ fill: axisTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: axisTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v}%`} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="before"
                      name={language === 'hi' ? 'पहले (%)' : 'Before EcoLoop (%)'}
                      fill={darkMode ? '#64748b' : '#94a3b8'}
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="after"
                      name={language === 'hi' ? 'अब (%)' : 'After EcoLoop (%)'}
                      fill="#2E7D32"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* 3. Landfill Diversion in kg */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.chartDiversion}
                </h2>
                <span className="font-mono-num text-xs font-semibold text-slate-600 dark:text-slate-300">
                  6,300 kg in W8
                </span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={ADMIN_DIVERSION_SERIES}
                    margin={{ top: 10, right: 12, left: -10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="week"
                      tick={{ fill: axisTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: axisTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v} kg`} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="greenKg"
                      stackId="a"
                      name={language === 'hi' ? 'हरा बैग (kg)' : 'Green Bio (kg)'}
                      fill="#2E7D32"
                    />
                    <Bar
                      dataKey="blueKg"
                      stackId="a"
                      name={language === 'hi' ? 'नीला बैग (kg)' : 'Blue Dry (kg)'}
                      fill="#1565C0"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* 4. Material Resale Revenue */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.chartRevenue}
                </h2>
                <span className="font-mono-num text-xs font-semibold text-[#1565C0] dark:text-blue-400">
                  Total: ₹1,07,300
                </span>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={ADMIN_RESALE_SERIES}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="material"
                      tick={{ fill: axisTickColor, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: axisTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, language === 'hi' ? 'आय' : 'Revenue']}
                    />
                    <Bar
                      dataKey="revenueInr"
                      name={language === 'hi' ? 'रीसेल आय (₹)' : 'Resale Revenue (₹)'}
                      fill="#1565C0"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Low Bag Stock Alert Banner for Machine Dispensers */}
          {(() => {
            const lowStockKiosks = kiosks.filter((k) => k.greenBagStock < 40 || k.blueBagStock < 40);
            if (lowStockKiosks.length === 0) return null;

            return (
              <div className="rounded-2xl border-2 border-amber-400 bg-amber-50/90 p-5 dark:border-amber-700/80 dark:bg-amber-950/40 shadow-sm animate-pulse-subtle">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-start gap-3.5">
                    <div className="rounded-xl bg-amber-500 p-2.5 text-white shadow-xs">
                      <AlertTriangle className="h-6 w-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-amber-200/80 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-900 dark:text-amber-200">
                          ATTENTION REQUIRED ({lowStockKiosks.length} KIOSK{lowStockKiosks.length > 1 ? 'S' : ''})
                        </span>
                        <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                          Automated Dispenser Bag Depletion
                        </span>
                      </div>
                      <h3 className="mt-1 font-display text-base font-bold text-amber-950 dark:text-amber-100">
                        Bags inside kiosk machine are running out — dispatch worker to refill roll cartridges
                      </h3>
                      <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
                        {lowStockKiosks.map((k) => `${k.id} (${k.location} - ${k.greenBagStock}G / ${k.blueBagStock}B left)`).join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {lowStockKiosks.slice(0, 2).map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => handleOpenRefillModal(k)}
                        className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-amber-700 transition"
                      >
                        <Truck className="h-4 w-4" />
                        <span>Alert Worker for {k.id}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Kiosks Status Table */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {t.kioskTableTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live sensor heartbeat and automated dispenser stock monitoring
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(['all', 'online', 'offline'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setKioskFilter(status)}
                    className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                      kioskFilter === status
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {status === 'all'
                      ? `All (${kiosks.length})`
                      : status === 'online'
                      ? `${t.onlineLabel} (${kiosks.filter((k) => k.online).length})`
                      : `${t.offlineLabel} (${kiosks.filter((k) => !k.online).length})`}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 pr-4">{t.colKioskId}</th>
                    <th className="px-4 py-3">{t.colLocation}</th>
                    <th className="px-4 py-3">{t.colBagStock}</th>
                    <th className="px-4 py-3">{t.colBinFill}</th>
                    <th className="px-4 py-3">{t.colStatus}</th>
                    <th className="py-3 pl-4 text-right">{t.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredKiosks.map((kiosk) => {
                    const isLowBagStock = kiosk.greenBagStock < 40 || kiosk.blueBagStock < 40;
                    const hasActiveRefill = complaints.some(
                      (c) =>
                        c.category === 'Damaged / Missing Bag Rolls' &&
                        c.title.includes(kiosk.id) &&
                        c.status !== 'resolved'
                    );

                    return (
                      <tr
                        key={kiosk.id}
                        className={`transition-colors ${
                          isLowBagStock
                            ? 'bg-amber-50/40 dark:bg-amber-950/20 hover:bg-amber-50/70 dark:hover:bg-amber-950/30'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td className="font-mono-num py-3.5 pr-4 font-bold text-slate-900 dark:text-white">
                          <div className="flex items-center gap-1.5">
                            <span>{kiosk.id}</span>
                            {isLowBagStock && (
                              <span
                                title="Low bag dispenser stock alert"
                                className="inline-flex items-center justify-center rounded-full bg-amber-500 p-0.5 text-white"
                              >
                                <AlertTriangle className="h-3 w-3" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-medium text-slate-900 dark:text-white">{kiosk.location}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {kiosk.ward} · {kiosk.lastSync}
                          </p>
                        </td>
                        <td className="font-mono-num px-4 py-3.5 text-xs font-semibold">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="text-[#2E7D32] dark:text-emerald-400">
                                {kiosk.greenBagStock} Green
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="text-[#1565C0] dark:text-blue-400">
                                {kiosk.blueBagStock} Blue
                              </span>
                            </div>
                            {isLowBagStock ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-950/80 dark:text-rose-300">
                                <AlertCircle className="h-3 w-3" />
                                <span>Low Stock ({kiosk.greenBagStock < 40 ? 'Green' : ''}{kiosk.greenBagStock < 40 && kiosk.blueBagStock < 40 ? ' & ' : ''}{kiosk.blueBagStock < 40 ? 'Blue' : ''})</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Stock OK</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                              <div
                                className={`h-full rounded-full ${
                                  kiosk.binFillPct >= 85
                                    ? 'bg-amber-600'
                                    : 'bg-[#1565C0]'
                                }`}
                                style={{ width: `${kiosk.binFillPct}%` }}
                              />
                            </div>
                            <span className="font-mono-num text-xs font-bold text-slate-700 dark:text-slate-300">
                              {kiosk.binFillPct}%
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          {kiosk.online ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E7D32] dark:text-emerald-400">
                              <Wifi className="h-4 w-4" />
                              <span>{t.onlineLabel}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
                              <WifiOff className="h-4 w-4" />
                              <span>{t.offlineLabel}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pl-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {isLowBagStock ? (
                              hasActiveRefill ? (
                                <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                                  <Truck className="h-3.5 w-3.5" />
                                  <span>Worker In-Transit</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenRefillModal(kiosk)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-amber-700 transition"
                                >
                                  <Truck className="h-3.5 w-3.5" />
                                  <span>Alert Worker to Refill</span>
                                </button>
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSimulateBagUsage(kiosk.id)}
                                title="Simulate resident dispensing 15 bag rolls"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                              >
                                <Package className="h-3 w-3" />
                                <span>Use 15 Bags</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Flagged Bags Review Section */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {t.flaggedTableTitle}
                </h2>
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                AI Vision Anomaly Detection
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 pr-4">ID</th>
                    <th className="px-4 py-3">{t.colResident}</th>
                    <th className="px-4 py-3">{t.colBag}</th>
                    <th className="px-4 py-3 text-right">{t.colPurity}</th>
                    <th className="px-4 py-3">{t.colReason}</th>
                    <th className="py-3 pl-4 text-right">{t.colAction}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {flaggedBags.map((bag) => (
                    <tr
                      key={bag.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-3.5 pr-4">
                        <p className="font-mono-num font-bold text-slate-900 dark:text-white">
                          {bag.bagCode}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {bag.kioskId} · {bag.timestamp}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900 dark:text-white">
                        {bag.residentName}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            bag.bagColor === 'green'
                              ? 'text-[#2E7D32] dark:text-emerald-400'
                              : 'text-[#1565C0] dark:text-blue-400'
                          }`}
                        >
                          <span
                            className={`h-2.5 w-2.5 rounded-sm ${
                              bag.bagColor === 'green' ? 'bg-[#2E7D32]' : 'bg-[#1565C0]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            {bag.bagColor === 'green' ? 'Green' : 'Blue'} ({bag.weightKg} kg)
                          </span>
                        </span>
                      </td>
                      <td className="font-mono-num px-4 py-3.5 text-right font-bold text-slate-900 dark:text-white">
                        {bag.aiPurityPct}%
                      </td>
                      <td className="max-w-xs px-4 py-3.5 text-slate-600 dark:text-slate-300">
                        {language === 'hi' ? bag.reasonHi : bag.reasonEn}
                      </td>
                      <td className="py-3.5 pl-4 text-right">
                        {bag.reviewStatus === 'awaiting' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleReviewFlaggedBag(bag.id, 'approved_full')}
                              className="min-h-[36px] rounded-lg bg-[#2E7D32] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#256628]"
                            >
                              {t.approveFull}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewFlaggedBag(bag.id, 'confirmed_reduced')}
                              className="min-h-[36px] rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                            >
                              {t.confirmReduced}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewFlaggedBag(bag.id, 'rejected')}
                              className="min-h-[36px] rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
                            >
                              {t.rejectBag}
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                              bag.reviewStatus === 'rejected'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-[#2E7D32] dark:text-emerald-400'
                            }`}
                          >
                            {bag.reviewStatus === 'rejected' ? (
                              <XCircle className="h-4 w-4" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4" />
                            )}
                            <span>
                              {bag.reviewStatus === 'approved_full'
                                ? 'Full Pay Approved'
                                : bag.reviewStatus === 'confirmed_reduced'
                                ? 'Half Pay Confirmed'
                                : 'Rejected'}
                            </span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ===================== TAB 2: COMPLAINTS & TASK DISPATCH ===================== */}
      {activeTab === 'complaints' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                All Community Complaints & Field Tasks
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Track issues reported by residents, assign to field workers, and review resolution proof
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Search input */}
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={complaintSearch}
                  onChange={(e) => setComplaintSearch(e.target.value)}
                  placeholder="Search complaints, residents, workers..."
                  className="rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {/* Status Filter Buttons */}
              <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(['all', 'pending', 'in_progress', 'resolved', 'rejected'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setComplaintStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize transition-colors ${
                      complaintStatusFilter === st
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {st === 'all' ? 'All' : st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Complaints Table */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-4">ID & Date</th>
                  <th className="px-4 py-3">Resident & Location</th>
                  <th className="px-4 py-3">Issue Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Assigned Worker</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="py-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredComplaints.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                      No complaints match the current filter or search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredComplaints.map((c) => (
                    <tr
                      key={c.id}
                      className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-3.5 pr-4">
                        <p className="font-mono-num font-bold text-slate-900 dark:text-white">
                          {c.id}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {new Date(c.createdAt).toLocaleDateString()}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {privacyMaskEnabled
                            ? `${c.residentName.split(' ')[0]} •••`
                            : c.residentName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {privacyMaskEnabled
                            ? maskAddress(c.residentAddress, c.ward)
                            : c.residentAddress}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {c.category}
                        </span>
                        <p className="truncate text-xs text-slate-500 max-w-xs dark:text-slate-400">
                          {c.title}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${priorityBadge(
                            c.priority
                          )}`}
                        >
                          {c.priority}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {c.assignedWorkerName ? (
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {c.assignedWorkerName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {c.assignedWorkerId}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs italic text-amber-600 dark:text-amber-400 font-semibold">
                            Unassigned
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">{statusBadge(c.status)}</td>
                      <td className="py-3.5 pl-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenAssignModal(c)}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            {c.assignedWorkerId ? 'Reassign' : 'Assign'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailComplaint(c)}
                            className="rounded-lg bg-[#2E7D32] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===================== TAB 3: MANAGE RESIDENTS ===================== */}
      {activeTab === 'residents' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Registered Residents ({residents.length})
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Community households enrolled in the circular segregation incentive program
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddResidentModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
            >
              <UserPlus className="h-4 w-4" />
              <span>Enroll New Resident</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-4">Resident ID & Name</th>
                  <th className="px-4 py-3">Ward & Address</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-right">Deposits</th>
                  <th className="px-4 py-3 text-right">Clean Streak</th>
                  <th className="px-4 py-3 text-right">Wallet Balance</th>
                  <th className="py-3 pl-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {residents.map((r) => (
                  <tr
                    key={r.id}
                    className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="py-3.5 pr-4">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {privacyMaskEnabled
                          ? `${r.name.split(' ')[0]} ${r.name.split(' ').slice(1).map(() => '•••').join(' ')}`
                          : r.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {r.id} · user:{' '}
                        <span className="font-semibold">
                          {privacyMaskEnabled
                            ? `${r.username.slice(0, 2)}•••`
                            : r.username}
                        </span>
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900 dark:text-white">{r.ward}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {privacyMaskEnabled
                          ? maskAddress(r.address, r.ward)
                          : r.address}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 font-mono">
                      <div>{privacyMaskEnabled ? maskPhone(r.phone) : r.phone}</div>
                      <div className="text-slate-400">
                        {privacyMaskEnabled ? maskEmail(r.email) : r.email}
                      </div>
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-right font-bold text-slate-900 dark:text-white">
                      {r.totalDeposits}
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-right font-bold text-[#2E7D32] dark:text-emerald-400">
                      {r.cleanStreak} bags
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-right font-bold text-slate-900 dark:text-white">
                      ₹{r.walletBalance.toFixed(2)}
                    </td>
                    <td className="py-3.5 pl-4 text-right">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Active</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===================== TAB 4: MANAGE WORKERS ===================== */}
      {activeTab === 'workers' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Informal Waste Workers & Field Partners ({workers.length})
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Collection partners, kiosk attendants, and recycling material handlers
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddWorkerModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
            >
              <UserPlus className="h-4 w-4" />
              <span>Register New Field Worker</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-4">Worker ID & Name</th>
                  <th className="px-4 py-3">Role & Zone</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-right">Active Tasks</th>
                  <th className="px-4 py-3 text-right">Completed Tasks</th>
                  <th className="px-4 py-3 text-right">Rating</th>
                  <th className="py-3 pl-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {workers.map((w) => (
                  <tr
                    key={w.id}
                    className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="py-3.5 pr-4">
                      <p className="font-bold text-slate-900 dark:text-white">{w.name}</p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {w.id} · user: <span className="font-semibold">{w.username}</span>
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                        {w.role}
                      </span>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{w.zone}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 font-mono">
                      <div>{privacyMaskEnabled ? maskPhone(w.phone) : w.phone}</div>
                      <div className="text-slate-400">
                        {privacyMaskEnabled ? maskEmail(w.email) : w.email}
                      </div>
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-right font-bold text-amber-600 dark:text-amber-400">
                      {w.assignedTasksCount}
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-right font-bold text-[#2E7D32] dark:text-emerald-400">
                      {w.completedTasksCount}
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-right font-bold text-slate-900 dark:text-white">
                      ★ {w.rating.toFixed(1)}
                    </td>
                    <td className="py-3.5 pl-4 text-right">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Active</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===================== TAB: GAMIFICATION & POINTS CONFIG ===================== */}
      {activeTab === 'gamification' && (
        <div className="space-y-6">
          {/* Header Banner */}
          <div className="rounded-3xl border border-slate-200 bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 p-6 text-white shadow-xl sm:p-8">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="space-y-2 max-w-xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                  <Trophy className="h-3.5 w-3.5 text-amber-300" />
                  <span>Pilot Municipal Sustainability Engine</span>
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight">
                  Points Configuration & Community Awards
                </h2>
                <p className="text-xs text-emerald-100/90 leading-relaxed sm:text-sm">
                  Modify reward point rates per kg for dry recyclables, issue society certificates of appreciation,
                  and monitor resident rankings across all ward societies.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowVerificationModal(true)}
                  className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-extrabold text-white shadow-lg transition hover:bg-emerald-500 shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>Verify Contribution</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowIssueCertModal(true)}
                  className="flex items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-3 text-xs font-extrabold text-white shadow-lg transition hover:bg-amber-600 shrink-0"
                >
                  <Award className="h-4 w-4" />
                  <span>Confer Certificate</span>
                </button>
              </div>
            </div>

            {/* Quick Metrics */}
            <div className="mt-8 grid grid-cols-1 gap-4 border-t border-emerald-700/50 pt-6 sm:grid-cols-4">
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                  Active Points Rules
                </span>
                <span className="text-2xl font-extrabold font-mono text-white mt-1 block">
                  {pointsConfig.length} Activities
                </span>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                  Total Points Awarded
                </span>
                <span className="text-2xl font-extrabold font-mono text-amber-300 mt-1 block">
                  ★ {residents.reduce((sum, r) => sum + (r.pointsAllTime || 0), 0)} pts
                </span>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                  Verified Waste Diverted
                </span>
                <span className="text-2xl font-extrabold font-mono text-white mt-1 block">
                  {residents.reduce((sum, r) => sum + (r.totalKgRecycled || 0), 0).toFixed(1)} kg
                </span>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                  Certificates Issued
                </span>
                <span className="text-2xl font-extrabold font-mono text-emerald-300 mt-1 block">
                  {certificates.length} Honors
                </span>
              </div>
            </div>
          </div>

          {/* Admin Leaderboard Scoring Formula Configurator & Audit Ledger */}
          <AdminScoringManagement
            residents={residents}
            scoringConfig={scoringConfig}
            pointsTransactions={pointsTransactions}
            onShowToast={showToast}
            onSaveScoringConfig={(updates) => store.updateScoringConfig(updates)}
            onAdjustPoints={(params) => store.adjustResidentPoints(params)}
            onRecalculateAudit={(params) => store.recalculatePointsAudit(params)}
          />

          {/* Section 1: Configurable Points Table */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Scale className="h-5 w-5 text-emerald-600" />
                  Activity Points Rates (Admins Can Modify)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Points awarded to residents after an authorized worker or administrator verifies the collection
                </p>
              </div>
              <span className="text-[11px] font-mono text-emerald-600 font-semibold bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-lg">
                Click 'Edit Rate' to change point values
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                    <th className="py-3 px-4">Recycling Activity / Material</th>
                    <th className="py-3 px-4">Unit of Measure</th>
                    <th className="py-3 px-4 text-center">Current Points Rate</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs">
                  {pointsConfig.map((rule) => {
                    const isEditing = editingRuleActivity === rule.activity;
                    return (
                      <tr key={rule.activity} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {rule.labelEn}
                          </p>
                          <p className="text-[11px] text-slate-400">{rule.labelHi}</p>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-block rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-bold uppercase text-slate-700 dark:text-slate-300 text-[10px]">
                            {rule.unit === 'kg' ? 'Per Kilogram (kg)' : rule.unit === 'event' ? 'Per Verified Event' : 'Bonus'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center font-mono">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min="1"
                                max="500"
                                value={editingRulePoints}
                                onChange={(e) => setEditingRulePoints(Number(e.target.value))}
                                className="w-16 px-2 py-1 text-center font-bold font-mono text-xs border border-emerald-500 rounded bg-emerald-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                              />
                              <span className="text-xs font-bold text-slate-400">pts</span>
                            </div>
                          ) : (
                            <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                              +{rule.pointsPerUnit} pts
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300 max-w-xs">
                          {rule.description}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {isEditing ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleUpdateRulePoints(rule.activity, editingRulePoints)}
                                className="px-3 py-1 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingRuleActivity(null)}
                                className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg text-xs hover:bg-slate-200 transition"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRuleActivity(rule.activity);
                                setEditingRulePoints(rule.pointsPerUnit);
                              }}
                              className="px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-semibold transition"
                            >
                              Edit Rate
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 2: Society Leaderboards Preview */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-amber-500" />
                  Live Society Leaderboards (Pilot Standings)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time ranking of residents based on verified contributions
                </p>
              </div>

              <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(['weekly', 'monthly', 'annual', 'all_time'] as LeaderboardPeriod[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => {
                      setAdminLeaderboardPeriod(p);
                      setAdminLeaderboard(store.getLeaderboard(p));
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition ${
                      adminLeaderboardPeriod === p
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {p.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                    <th className="py-3 px-4 text-center w-14">Rank</th>
                    <th className="py-3 px-4">Resident</th>
                    <th className="py-3 px-4">Society / Apartment</th>
                    <th className="py-3 px-4 text-center">Recycled (kg)</th>
                    <th className="py-3 px-4 text-center">Streak</th>
                    <th className="py-3 px-4 text-right">Points ({adminLeaderboardPeriod})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs">
                  {adminLeaderboard.map((entry) => (
                    <tr key={entry.residentId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-3 px-4 text-center font-bold">
                        {entry.rank === 1 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-400 text-white font-extrabold text-[11px]">
                            1
                          </span>
                        ) : entry.rank === 2 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300 text-slate-800 font-extrabold text-[11px]">
                            2
                          </span>
                        ) : entry.rank === 3 ? (
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-700 text-white font-extrabold text-[11px]">
                            3
                          </span>
                        ) : (
                          <span className="font-mono text-slate-400">#{entry.rank}</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {privacyMaskEnabled
                            ? `${entry.name.split(' ')[0]} •••`
                            : entry.name}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono">{entry.residentId}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-slate-700 dark:text-slate-300 font-medium">
                          {entry.society}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {privacyMaskEnabled ? maskApartment(entry.flatNumber) : entry.flatNumber}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                        {entry.totalKg.toFixed(1)} kg
                        <span className="block text-[10px] font-normal text-slate-400">
                          {entry.verifiedBags} bags · {entry.averagePurityPct.toFixed(1)}% purity
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-semibold text-amber-600 dark:text-amber-400">
                        {entry.weeklyStreak} bags
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                          +{entry.points} pts
                        </span>
                        <span className="block text-[10px] text-slate-400 font-mono">
                          W:{entry.scoreBreakdown.weightPoints} B:{entry.scoreBreakdown.bagPoints} P:{entry.scoreBreakdown.purityBonusPoints} S:{entry.scoreBreakdown.consistencyBonusPoints}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 3: Issued Certificates of Appreciation */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="h-5 w-5 text-amber-500" />
                  Conferred Certificates of Appreciation ({certificates.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Monthly and yearly honors issued to high-performing society recyclers
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowIssueCertModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-600 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Issue New Certificate</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {certificates.map((cert) => (
                <div
                  key={cert.id}
                  className="p-5 rounded-2xl border border-amber-300/80 bg-gradient-to-br from-amber-50/50 via-white to-emerald-50/40 dark:border-amber-600/40 dark:from-slate-900 dark:via-slate-900 dark:to-slate-900 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        {cert.periodType.toUpperCase()} · {cert.period}
                      </span>
                      <h4 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                        {cert.title}
                      </h4>
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        Conferred to {cert.recipientName} ({cert.society})
                      </p>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      {cert.certificateNumber}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 italic">
                    "{cert.description}"
                  </p>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between text-xs text-slate-500">
                    <span>Verified Recycled: {cert.totalKgRecycled} kg</span>
                    <span className="font-bold text-emerald-600">★ {cert.totalPointsEarned} pts</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Section 4: Certified Recycling Verifications & Audit Log */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileCheck className="h-5 w-5 text-emerald-600" />
                  <span>Certified Recycling Verifications & Audit Log ({verifications.length})</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Municipal authority certified recycling contributions. Field workers do not have verification permissions.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowVerificationModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Verify Resident Contribution</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                    <th className="py-3 px-4">Resident & Flat</th>
                    <th className="py-3 px-4">Activity / Material</th>
                    <th className="py-3 px-4 text-center">Weight</th>
                    <th className="py-3 px-4 text-right">Points Credited</th>
                    <th className="py-3 px-4">Certified By</th>
                    <th className="py-3 px-4">Date & Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs">
                  {verifications.map((record) => (
                    <tr key={record.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {privacyMaskEnabled
                            ? `${record.residentName.split(' ')[0]} •••`
                            : record.residentName}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {privacyMaskEnabled
                            ? `${maskApartment(record.flatNumber)} · ${record.society}`
                            : `${record.flatNumber} · ${record.society}`}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-block rounded-md bg-emerald-100 px-2 py-0.5 font-bold uppercase text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px]">
                          {record.activity.replace('_', ' ')}
                        </span>
                        {record.notes && (
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 italic line-clamp-1">
                            {record.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {record.weightKg ? `${record.weightKg.toFixed(1)} kg` : '—'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400">
                          +{record.pointsAwarded} pts
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold">
                          {record.verifiedByWorkerName} ({record.verifiedByRole.toUpperCase()})
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                        {new Date(record.timestamp).toLocaleDateString()}{' '}
                        {new Date(record.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ===================== TAB 2: WITHDRAWALS & AUDIT LEDGER ===================== */}
      {activeTab === 'payouts' && (
        <div className="space-y-6">
          {/* Payout Requests Management */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                  <IndianRupee className="h-5 w-5 text-[#2E7D32] dark:text-emerald-400" />
                  <span>Resident UPI Withdrawal Requests ({payouts.length})</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Approve, process, complete, or reject withdrawals. Rejections &amp; failures atomically restore reserved funds.
                </p>
              </div>

              <div className="flex flex-wrap items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(['all', 'pending', 'approved', 'processing', 'completed', 'rejected', 'failed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPayoutStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize transition ${
                      payoutStatusFilter === st
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 pr-4">Payout ID &amp; Date</th>
                    <th className="px-4 py-3">Resident</th>
                    <th className="px-4 py-3">UPI VPA &amp; UTR</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="py-3 pl-4 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {payouts
                    .filter((p) => payoutStatusFilter === 'all' || p.status === payoutStatusFilter)
                    .map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-3.5 pr-4">
                          <p className="font-mono text-xs font-bold text-slate-900 dark:text-white">{p.id}</p>
                          <p className="text-[11px] text-slate-400">
                            {new Date(p.createdAt || p.timestamp).toLocaleString()}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {privacyMaskEnabled ? `${p.residentName.split(' ')[0]} •••` : p.residentName}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400">{p.residentId}</p>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs">
                          <div className="text-slate-800 dark:text-slate-200">
                            {privacyMaskEnabled ? `${p.upiId.slice(0, 3)}•••@${p.upiId.split('@')[1] || 'upi'}` : p.upiId}
                          </div>
                          <div className="text-[11px] text-slate-400">UTR: {p.utr}</div>
                        </td>
                        <td className="font-mono-num px-4 py-3.5 text-right font-extrabold text-slate-900 dark:text-white">
                          ₹{p.amount.toFixed(2)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                              p.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : p.status === 'pending'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : p.status === 'approved' || p.status === 'processing'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {p.status}
                          </span>
                          {(p.reviewNote || p.failureReason) && (
                            <p className="mt-1 text-[11px] text-slate-500 max-w-xs truncate">
                              {p.reviewNote || p.failureReason}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 pl-4 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {p.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  disabled={processingPayoutId === p.id}
                                  onClick={() => handlePayoutAction(p.id, 'approve', 'Verified & approved by Admin')}
                                  className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={processingPayoutId === p.id}
                                  onClick={() => handlePayoutAction(p.id, 'complete', 'Instant IMPS settlement completed')}
                                  className="rounded-lg bg-[#2E7D32] px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  disabled={processingPayoutId === p.id}
                                  onClick={() => {
                                    setRejectModalPayout({ payout: p, action: 'reject' });
                                    setRejectReason('');
                                  }}
                                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {p.status === 'approved' && (
                              <>
                                <button
                                  type="button"
                                  disabled={processingPayoutId === p.id}
                                  onClick={() => handlePayoutAction(p.id, 'process', 'Dispatched to NPCI IMPS bank rail')}
                                  className="rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                                >
                                  Process
                                </button>
                                <button
                                  type="button"
                                  disabled={processingPayoutId === p.id}
                                  onClick={() => handlePayoutAction(p.id, 'complete', 'Bank settlement verified')}
                                  className="rounded-lg bg-[#2E7D32] px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  disabled={processingPayoutId === p.id}
                                  onClick={() => {
                                    setRejectModalPayout({ payout: p, action: 'reject' });
                                    setRejectReason('');
                                  }}
                                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                            {p.status === 'processing' && (
                              <>
                                <button
                                  type="button"
                                  disabled={processingPayoutId === p.id}
                                  onClick={() => handlePayoutAction(p.id, 'complete', 'IMPS UTR settled')}
                                  className="rounded-lg bg-[#2E7D32] px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                                >
                                  Mark Completed
                                </button>
                                <button
                                  type="button"
                                  disabled={processingPayoutId === p.id}
                                  onClick={() => {
                                    setRejectModalPayout({ payout: p, action: 'fail' });
                                    setRejectReason('Bank switch timeout — auto refund');
                                  }}
                                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                                >
                                  Mark Failed
                                </button>
                              </>
                            )}
                            {(p.status === 'completed' || p.status === 'rejected' || p.status === 'failed') && (
                              <span className="text-[11px] text-slate-400 font-semibold">
                                Finalized
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Admin Audited Balance Adjustment */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Administrative Wallet Adjustment (Audited)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every administrative credit or debit is permanently recorded with admin identity and mandatory reason.
            </p>
            <form onSubmit={handleAdjustWalletSubmit} className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
              <select
                value={adjustResidentId}
                onChange={(e) => setAdjustResidentId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {residents.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} · {r.name} (₹{r.walletBalance.toFixed(2)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Amount (+credit or -debit)"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="text"
                required
                placeholder="Mandatory audit reason (e.g. Kiosk deposit dispute credit)"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={adjustSubmitting}
                className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {adjustSubmitting ? 'Recording…' : 'Record Adjustment'}
              </button>
            </form>
          </section>

          {/* Immutable Global Financial Ledger */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="h-5 w-5 text-emerald-600" />
                  <span>Immutable Financial Transaction Audit Ledger ({walletTransactions.length})</span>
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Append-only financial history protected by SQLite immutability triggers
                </p>
              </div>
            </div>
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2 pr-3">Tx ID &amp; Time</th>
                    <th className="px-3 py-2">Resident</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2 text-right">Prev → New Balance</th>
                    <th className="px-3 py-2 text-right">Delta</th>
                    <th className="py-2 pl-3">Actor &amp; Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {walletTransactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 pr-3 font-mono">
                        <div className="font-bold text-slate-900 dark:text-white">{tx.id}</div>
                        <div className="text-[10px] text-slate-400">{new Date(tx.createdAt).toLocaleString()}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {tx.residentId}
                      </td>
                      <td className="px-3 py-2.5 uppercase font-bold text-slate-600 dark:text-slate-300">
                        {tx.type.replace('_', ' ')}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-500">
                        ₹{tx.previousBalance.toFixed(2)} → <strong className="text-slate-900 dark:text-white">₹{tx.resultingBalance.toFixed(2)}</strong>
                      </td>
                      <td className={`px-3 py-2.5 text-right font-mono font-bold ${tx.amount < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {tx.amount >= 0 ? `+₹${tx.amount.toFixed(2)}` : `-₹${Math.abs(tx.amount).toFixed(2)}`}
                      </td>
                      <td className="py-2.5 pl-3 text-slate-600 dark:text-slate-300">
                        <span className="font-semibold">[{tx.actorRole}] {tx.actorId}</span>
                        {tx.reason && <span className="block text-[11px] text-slate-400">{tx.reason}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ===================== TAB: RECYCLING PERFORMANCE & REWARD CONFIG ===================== */}
      {activeTab === 'performance' && (
        <AdminRecyclingPerformanceTab
          residents={residents}
          bags={recyclingBags}
          payouts={payouts}
          rewardConfig={rewardConfig}
          privacyMaskEnabled={privacyMaskEnabled}
          onShowToast={showToast}
          onSaveRewardConfig={(updates) => store.updateRewardConfig(updates)}
          onAuditBag={(bagId, params) => store.verifyRecyclingBag(bagId, params)}
        />
      )}

      {/* ===================== TAB: MACHINE SECURITY, TAMPER DETECTION & ALERTS ===================== */}
      {activeTab === 'security' && (
        <AdminSecurityDashboard
          kiosks={kiosks}
          workers={workers}
          alerts={securityAlerts}
          auditLogs={securityAuditLogs}
          config={securityConfig}
          onShowToast={showToast}
          onUpdateConfig={(updates) => store.updateSecurityConfig(updates)}
          onAcknowledgeAlert={(alertId, note) => store.acknowledgeSecurityAlert(alertId, note)}
          onAssignAlert={(alertId, assigneeId, assigneeName) =>
            store.assignSecurityAlert(alertId, assigneeId, assigneeName)
          }
          onAddNote={(alertId, note) => store.addSecurityInvestigationNote(alertId, note)}
          onResolveAlert={(alertId, resolutionNote, clearInspectionFlag) =>
            store.resolveSecurityAlert(alertId, resolutionNote, clearInspectionFlag)
          }
          onClearInspection={(machineId, notes) => store.clearMachineInspection(machineId, notes)}
          onSimulateEvent={(machineId, threatType, customNotes) =>
            store.simulateSecurityEvent(machineId, threatType, customNotes)
          }
          onGetProvisioning={(machineId) => store.getMachineProvisioningInfo(machineId)}
          onPlayCriticalTestChime={playCriticalSecurityChime}
        />
      )}

      {/* ===================== TAB 5: DATA & SYSTEM SETTINGS ===================== */}
      {activeTab === 'settings' && (
        <section className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Website Data Management & Pilot Configuration
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Manage local database persistence, restore mock demo seeds, and configure ward rules
            </p>

            <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Reset Data Card */}
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-5 dark:border-rose-950 dark:bg-rose-950/20">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-200">
                    <RefreshCw className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Reset Demo Data
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Restore default demo complaints, residents, and tasks
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  Resets complaints, new registrations, and status updates back to original pilot benchmark data.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await store.resetToDefaults();
                    showToast('Central database reset to clean default demonstration data');
                  }}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Reset Database to Demo Defaults</span>
                </button>
              </div>

              {/* Pilot Policy Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-800/40">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Pilot Payout Policies
                </h3>
                <div className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex justify-between">
                    <span>Dry Waste (Blue Bag) Rate:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">₹12.00 / kg</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Wet Waste (Green Bag) Rate:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">₹3.00 / kg</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Worker Monthly Honorarium:</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">₹6,500.00 / mo</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Minimum Purity for Full Pay:</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">90%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===================== KIOSK BAG REFILL DISPATCH MODAL ===================== */}
      {refillModalKiosk && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-amber-500 p-2 text-white">
                  <Truck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Alert Worker for Bag Refill
                  </h3>
                  <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {refillModalKiosk.id} · {refillModalKiosk.location} ({refillModalKiosk.ward})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRefillModalKiosk(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Current Stock Snapshot */}
            <div className="mt-4 rounded-xl bg-amber-50/70 p-3.5 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50">
              <div className="flex items-center justify-between text-xs font-bold text-amber-900 dark:text-amber-200">
                <span>Current Dispenser Stock Status:</span>
                <span className="font-mono text-[11px] uppercase tracking-wider text-rose-600 dark:text-rose-400">
                  Depleted (&lt; 40 rolls)
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-white p-2.5 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">
                    Green Wet Waste Rolls
                  </span>
                  <span className="font-mono text-base font-extrabold text-slate-900 dark:text-white mt-0.5 block">
                    {refillModalKiosk.greenBagStock} left
                  </span>
                </div>
                <div className="rounded-lg bg-white p-2.5 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <span className="text-[10px] uppercase font-bold text-blue-700 dark:text-blue-400 block">
                    Blue Dry Waste Rolls
                  </span>
                  <span className="font-mono text-base font-extrabold text-slate-900 dark:text-white mt-0.5 block">
                    {refillModalKiosk.blueBagStock} left
                  </span>
                </div>
              </div>
            </div>

            <form onSubmit={handleConfirmRefillDispatch} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Dispatch Field Worker to Refill
                </label>
                <select
                  value={refillWorkerId}
                  onChange={(e) => setRefillWorkerId(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.id}) — {w.role} · {w.zone}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Selecting a worker creates an urgent task in their queue and sends an immediate alert notification to their dashboard.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Dispatch Instructions / Cartridge Notes
                </label>
                <textarea
                  rows={2}
                  value={refillAdminNotes}
                  onChange={(e) => setRefillAdminNotes(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2.5 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setRefillModalKiosk(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-amber-700 transition"
                >
                  <Truck className="h-4 w-4" />
                  <span>Send Refill Alert &amp; Task</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== ASSIGN COMPLAINT MODAL ===================== */}
      {assignModalComplaint && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Assign Complaint to Worker
                </h3>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {assignModalComplaint.id} · {assignModalComplaint.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalComplaint(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAssignment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Select Field Worker
                </label>
                <select
                  value={selectedWorkerId}
                  onChange={(e) => setSelectedWorkerId(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.id}) — {w.role} · {w.zone}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Priority Level
                </label>
                <select
                  value={assignPriority}
                  onChange={(e) => setAssignPriority(e.target.value as ComplaintPriority)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Instructions / Dispatch Notes
                </label>
                <textarea
                  rows={3}
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="E.g., Please visit location between 11 AM - 1 PM with replacement bags..."
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalComplaint(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
                >
                  Confirm & Dispatch Worker
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== COMPLAINT DETAIL & AUDIT MODAL ===================== */}
      {detailComplaint && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                    {detailComplaint.id}
                  </span>
                  {statusBadge(detailComplaint.status)}
                </div>
                <h3 className="mt-1 font-display text-base font-bold text-slate-900 dark:text-white">
                  {detailComplaint.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailComplaint(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-xs dark:bg-slate-800/50">
                <div>
                  <span className="text-slate-500">Resident:</span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {privacyMaskEnabled
                      ? `${detailComplaint.residentName.split(' ')[0]} •••`
                      : detailComplaint.residentName}{' '}
                    ({detailComplaint.residentId})
                  </p>
                  <p className="font-mono text-slate-500">
                    {privacyMaskEnabled
                      ? maskPhone(detailComplaint.residentPhone)
                      : detailComplaint.residentPhone}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Location:</span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {detailComplaint.ward}
                  </p>
                  <p className="text-slate-500">
                    {privacyMaskEnabled
                      ? maskAddress(detailComplaint.residentAddress, detailComplaint.ward)
                      : detailComplaint.residentAddress}
                  </p>
                </div>
              </div>

              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Description
                </span>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                  {detailComplaint.description}
                </p>
              </div>

              {/* Photo Proof if Available */}
              {detailComplaint.completionProofPhoto && (
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Completion Proof Photo
                  </span>
                  <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                    <img
                      src={detailComplaint.completionProofPhoto}
                      alt="Completion Proof"
                      className="h-44 w-full object-cover"
                    />
                  </div>
                </div>
              )}

              {/* Timeline Updates */}
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Activity Timeline ({detailComplaint.updates.length} updates)
                </span>
                <div className="mt-2 space-y-2 border-l-2 border-slate-200 pl-4 dark:border-slate-800">
                  {detailComplaint.updates.map((upd) => (
                    <div key={upd.id} className="text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {upd.authorName} ({upd.authorRole})
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {new Date(upd.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-300">{upd.message}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Add Admin Note Form */}
              <form onSubmit={handleAddComment} className="pt-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={addCommentText}
                    onChange={(e) => setAddCommentText(e.target.value)}
                    placeholder="Add an administrator note or update..."
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#2E7D32] px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    Post Note
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ===================== ADD NEW RESIDENT MODAL ===================== */}
      {showAddResidentModal && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Enroll New Resident Household
              </h3>
              <button
                type="button"
                onClick={() => setShowAddResidentModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateResident} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newResidentForm.name}
                  onChange={(e) => setNewResidentForm({ ...newResidentForm, name: e.target.value })}
                  placeholder="e.g. Sumanth Rao"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Login Username *
                </label>
                <input
                  type="text"
                  required
                  value={newResidentForm.username}
                  onChange={(e) =>
                    setNewResidentForm({ ...newResidentForm, username: e.target.value })
                  }
                  placeholder="e.g. sumanth"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={newResidentForm.phone}
                  onChange={(e) => setNewResidentForm({ ...newResidentForm, phone: e.target.value })}
                  placeholder="+91 98450 00000"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Address / Flat Details *
                </label>
                <input
                  type="text"
                  required
                  value={newResidentForm.address}
                  onChange={(e) =>
                    setNewResidentForm({ ...newResidentForm, address: e.target.value })
                  }
                  placeholder="Flat 101, Green View, 8th Main"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddResidentModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
                >
                  Register Resident
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== ADD NEW WORKER MODAL ===================== */}
      {showAddWorkerModal && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Register New Field Worker
              </h3>
              <button
                type="button"
                onClick={() => setShowAddWorkerModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateWorker} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newWorkerForm.name}
                  onChange={(e) => setNewWorkerForm({ ...newWorkerForm, name: e.target.value })}
                  placeholder="e.g. Suresh Gowda"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Login Username *
                </label>
                <input
                  type="text"
                  required
                  value={newWorkerForm.username}
                  onChange={(e) =>
                    setNewWorkerForm({ ...newWorkerForm, username: e.target.value })
                  }
                  placeholder="e.g. sureshg"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={newWorkerForm.phone}
                  onChange={(e) => setNewWorkerForm({ ...newWorkerForm, phone: e.target.value })}
                  placeholder="+91 98450 11111"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Worker Role *
                </label>
                <select
                  value={newWorkerForm.role}
                  onChange={(e) =>
                    setNewWorkerForm({ ...newWorkerForm, role: e.target.value as WorkerRoleType })
                  }
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="Collection Partner">Collection Partner</option>
                  <option value="Kiosk Attendant">Kiosk Attendant</option>
                  <option value="Material Handler">Material Handler</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Operational Zone *
                </label>
                <input
                  type="text"
                  required
                  value={newWorkerForm.zone}
                  onChange={(e) => setNewWorkerForm({ ...newWorkerForm, zone: e.target.value })}
                  placeholder="Indiranagar Zone (Ward 14)"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddWorkerModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
                >
                  Register Worker
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Issue Certificate Modal */}
      {showIssueCertModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-amber-500/10 text-amber-600 rounded-xl">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Confer Certificate of Appreciation
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Official Recognition Conferred by Municipal Pilot Authority
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIssueCertModal(false)}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleIssueCertificateSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                  Recipient Resident *
                </label>
                <select
                  value={issueCertForm.recipientId}
                  onChange={(e) => setIssueCertForm({ ...issueCertForm, recipientId: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {residents.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.apartment} · {r.society || r.ward})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Recognition Period Type *
                  </label>
                  <select
                    value={issueCertForm.periodType}
                    onChange={(e) =>
                      setIssueCertForm({
                        ...issueCertForm,
                        periodType: e.target.value as 'monthly' | 'yearly' | 'special',
                      })
                    }
                    className="w-full text-xs px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    <option value="monthly">Monthly Award</option>
                    <option value="yearly">Yearly / Annual Honor</option>
                    <option value="special">Special Campaign Citation</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Award Badge Tier *
                  </label>
                  <select
                    value={issueCertForm.badgeType}
                    onChange={(e) =>
                      setIssueCertForm({
                        ...issueCertForm,
                        badgeType: e.target.value as 'gold' | 'silver' | 'bronze' | 'green',
                      })
                    }
                    className="w-full text-xs px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    <option value="gold">🥇 Gold / Champion</option>
                    <option value="silver">🥈 Silver</option>
                    <option value="bronze">🥉 Bronze</option>
                    <option value="green">🌿 Green Citizen</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                  Certificate Title *
                </label>
                <input
                  type="text"
                  required
                  value={issueCertForm.title}
                  onChange={(e) => setIssueCertForm({ ...issueCertForm, title: e.target.value })}
                  placeholder="e.g. Star Recycler of the Month"
                  className="w-full text-xs px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                  Achievement Citation / Description *
                </label>
                <textarea
                  rows={2}
                  required
                  value={issueCertForm.description}
                  onChange={(e) => setIssueCertForm({ ...issueCertForm, description: e.target.value })}
                  placeholder="Recognized for top community recycling output and proper wet-dry waste segregation..."
                  className="w-full text-xs px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Period Label *
                  </label>
                  <input
                    type="text"
                    required
                    value={issueCertForm.period}
                    onChange={(e) => setIssueCertForm({ ...issueCertForm, period: e.target.value })}
                    placeholder="November 2026"
                    className="w-full text-xs px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1">
                    Authority Signature *
                  </label>
                  <input
                    type="text"
                    required
                    value={issueCertForm.verifiedBy}
                    onChange={(e) => setIssueCertForm({ ...issueCertForm, verifiedBy: e.target.value })}
                    placeholder="Sustainability Board & BBMP"
                    className="w-full text-xs px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowIssueCertModal(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 rounded-xl shadow-md transition"
                >
                  Confer Certificate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject / Fail Withdrawal Modal with Mandatory Reason */}
      {rejectModalPayout && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {rejectModalPayout.action === 'reject' ? 'Reject Withdrawal & Refund' : 'Mark Withdrawal Failed & Refund'}
              </h3>
              <button
                type="button"
                onClick={() => setRejectModalPayout(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleConfirmRejectFail} className="mt-4 space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Withdrawal <strong className="font-mono">{rejectModalPayout.payout.id}</strong> for{' '}
                <strong>₹{rejectModalPayout.payout.amount.toFixed(2)}</strong> will be marked as{' '}
                <strong>{rejectModalPayout.action === 'reject' ? 'rejected' : 'failed'}</strong>, and{' '}
                ₹{rejectModalPayout.payout.amount.toFixed(2)} will be atomically refunded to the resident&apos;s wallet.
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Mandatory Audit Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Enter reason (e.g. Invalid beneficiary VPA or compliance hold)..."
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectModalPayout(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!rejectReason.trim() || processingPayoutId === rejectModalPayout.payout.id}
                  className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  Confirm Refund &amp; Update
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Recycling Verification Modal */}
      <RecyclingVerificationModal
        isOpen={showVerificationModal}
        onClose={() => setShowVerificationModal(false)}
        residents={residents}
        pointsConfig={pointsConfig}
        workerId="ADM-001"
        workerName="Municipal Administrator"
        userRole="admin"
        onVerify={handleAdminVerify}
      />
    </div>
  );
};
