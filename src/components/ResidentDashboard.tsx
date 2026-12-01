import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Award,
  Bell,
  Camera,
  CheckCircle2,
  Clock,
  Crown,
  Edit2,
  FileText,
  Flame,
  Gift,
  History,
  Home,
  IndianRupee,
  Leaf,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  Truck,
  Upload,
  User,
  Wallet,
  Wifi,
  X,
  XCircle,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calculateResidentPurityStats,
  RESIDENT_PURITY_ISSUES,
} from '../data/mockData';
import { TRANSLATIONS } from '../i18n';
import { authService } from '../services/auth';
import { store } from '../services/store';
import { uploadEcoLoopImage } from '../lib/firebaseStorageUpload';
import { InfoPopover } from './common/InteractiveUI';
import {
  getPurityQualityFactor,
  STREAK_MILESTONES,
} from '../utils/recyclingPerformance';
import type {
  AppNotification,
  BagColor,
  CertificateRecord,
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  Language,
  LeaderboardEntry,
  LeaderboardPeriod,
  PayoutRecord,
  PointsRuleConfig,
  RecyclingBagRecord,
  RecyclingRewardConfig,
  RedeemableReward,
  ResidentProfile,
  RewardRedemption,
  ScoringConfig,
  SyncStateInfo,
  WalletTransactionRecord,
  WasteMaterialCategory,
  WithdrawalStatus,
} from '../types';
import {
  computeResidentPerformance,
  WASTE_CATEGORIES,
  WASTE_CATEGORY_LABELS,
} from '../utils/recyclingPerformance';
import { Leaderboard } from './Leaderboard';
import { CertificatesModal } from './CertificatesModal';
import { MyRecyclingPerformance } from './MyRecyclingPerformance';
import { RewardsStoreModal } from './RewardsStoreModal';
import { SecureUpiCheckoutModal, type WithdrawalSubmitResult } from './SecureUpiCheckoutModal';

interface ResidentDashboardProps {
  language: Language;
  darkMode: boolean;
  onGoToAiDemo: () => void;
  activeSubTab?: 'overview' | 'leaderboard' | 'complaints' | 'notifications' | 'profile';
  onSubTabChange?: (tab: 'overview' | 'leaderboard' | 'complaints' | 'notifications' | 'profile') => void;
}

export const ResidentDashboard: React.FC<ResidentDashboardProps> = ({
  language,
  darkMode,
  onGoToAiDemo,
  activeSubTab: externalSubTab,
  onSubTabChange,
}) => {
  const t = TRANSLATIONS[language];
  const currentUser = authService.getCurrentUser();
  const residentId = currentUser?.id || 'RES-1042';

  const [internalTab, setInternalTab] = useState<'overview' | 'leaderboard' | 'complaints' | 'notifications' | 'profile'>('overview');
  const activeTab = externalSubTab || internalTab;

  const setActiveTab = (tab: 'overview' | 'leaderboard' | 'complaints' | 'notifications' | 'profile') => {
    setInternalTab(tab);
    if (onSubTabChange) onSubTabChange(tab);
  };

  const greenKg = 84.2;
  const blueKg = 58.6;
  const computedTotalKg = Number((greenKg + blueKg).toFixed(1)); // Exactly 142.8 kg

  const emptyFallbackProfile: ResidentProfile = {
    id: residentId,
    name: currentUser?.name || 'Resident',
    username: currentUser?.username || '',
    phone: currentUser?.phone || '',
    email: currentUser?.email || '',
    address: '',
    ward: 'Ward 14 (Indiranagar)',
    apartment: '',
    society: '',
    totalDeposits: 0,
    cleanStreak: 0,
    walletBalance: 0,
    reservedBalance: 0,
    lifetimeEarnings: 0,
    status: 'active',
    registeredDate: '',
    pointsWeekly: 0,
    pointsMonthly: 0,
    pointsAnnual: 0,
    pointsAllTime: 0,
    totalKgRecycled: 0,
    badges: [],
    privacyHideFlat: false,
  };

  // Authoritative state synchronized from centralized backend DB
  const [profile, setProfile] = useState<ResidentProfile>(
    () => store.getResidentById(residentId) || emptyFallbackProfile
  );
  const [complaints, setComplaints] = useState<Complaint[]>(
    () => store.getComplaintsForResident(residentId)
  );
  const [notifications, setNotifications] = useState<AppNotification[]>(
    () => store.getNotifications('resident', residentId)
  );
  const [payouts, setPayouts] = useState<PayoutRecord[]>(
    () => store.getPayouts(residentId)
  );
  const [walletTransactions, setWalletTransactions] = useState<WalletTransactionRecord[]>(
    () => store.getWalletTransactions(residentId)
  );
  const [recyclingBags, setRecyclingBags] = useState<RecyclingBagRecord[]>(
    () => store.getRecyclingBags(residentId)
  );
  const [rewardConfig, setRewardConfig] = useState<RecyclingRewardConfig>(
    () => store.getRewardConfig()
  );
  const [unlockedMilestones, setUnlockedMilestones] = useState<number[]>(
    () => store.getUnlockedMilestones(residentId)
  );
  const [syncState, setSyncState] = useState<SyncStateInfo>(() => store.getSyncState());

  // Derived balances straight from centralized server profile (NO local overrides!)
  const walletBalance = profile?.walletBalance ?? 0;
  const reservedBalance = profile?.reservedBalance ?? 0;
  const lifetimeEarnings = profile?.lifetimeEarnings ?? 0;

  // Gamification & Rewards state
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<LeaderboardPeriod>('weekly');
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>(
    () => store.getLeaderboard('weekly', residentId)
  );
  const [certificates, setCertificates] = useState<CertificateRecord[]>(
    () => store.getResidentCertificates(residentId)
  );
  const [rewards, setRewards] = useState<RedeemableReward[]>(
    () => store.getRedeemableRewards()
  );
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>(
    () => store.getRedemptions(residentId)
  );
  const [pointsConfig, setPointsConfig] = useState<PointsRuleConfig[]>(
    () => store.getPointsConfig()
  );
  const [scoringConfig, setScoringConfig] = useState<ScoringConfig>(
    () => store.getScoringConfig()
  );
  const [certificatesModalOpen, setCertificatesModalOpen] = useState(false);
  const [rewardsModalOpen, setRewardsModalOpen] = useState(false);

  // UPI Modal state
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [upiId, setUpiId] = useState('priya.sharma@okicici');

  // New Complaint Modal state
  const [newComplaintModalOpen, setNewComplaintModalOpen] = useState(false);
  const [complaintCategory, setComplaintCategory] = useState<ComplaintCategory>('Kiosk Machine Offline / Full');
  const [complaintTitle, setComplaintTitle] = useState('');
  const [complaintDescription, setComplaintDescription] = useState('');
  const [complaintPriority, setComplaintPriority] = useState<ComplaintPriority>('medium');
  const [complaintPhoto, setComplaintPhoto] = useState<string | null>(null);
  const [submittingComplaint, setSubmittingComplaint] = useState(false);

  // Complaint Filter
  const [complaintStatusFilter, setComplaintStatusFilter] = useState<'all' | ComplaintStatus>('all');

  // Edit Profile Modal
  const [editProfileModalOpen, setEditProfileModalOpen] = useState(false);
  const [editName, setEditName] = useState(profile.name);
  const [editPhone, setEditPhone] = useState(profile.phone);
  const [editAddress, setEditAddress] = useState(profile.address);
  const [editApartment, setEditApartment] = useState(profile.apartment);
  const [savingProfile, setSavingProfile] = useState(false);

  // Submit Recycling Bag Modal state
  const [submitBagModalOpen, setSubmitBagModalOpen] = useState(false);
  const [bagFormColor, setBagFormColor] = useState<BagColor>('blue');
  const [bagFormCategory, setBagFormCategory] = useState<WasteMaterialCategory>('plastic');
  const [bagFormWeight, setBagFormWeight] = useState('3.5');
  const [bagFormKiosk, setBagFormKiosk] = useState('Indiranagar Metro Smart Kiosk');
  const [submittingBag, setSubmittingBag] = useState(false);

  // Toast feedback
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), 4000);
  };

  useEffect(() => {
    const syncLocalFromStore = () => {
      const p = store.getResidentById(residentId);
      if (p) setProfile(p);
      setComplaints(store.getComplaintsForResident(residentId));
      setNotifications(store.getNotifications('resident', residentId));
      setPayouts(store.getPayouts(residentId));
      setWalletTransactions(store.getWalletTransactions(residentId));
      setLeaderboardEntries(store.getLeaderboard(leaderboardPeriod, residentId));
      setCertificates(store.getResidentCertificates(residentId));
      setRewards(store.getRedeemableRewards());
      setRedemptions(store.getRedemptions(residentId));
      setPointsConfig(store.getPointsConfig());
      setScoringConfig(store.getScoringConfig());
      setRecyclingBags(store.getRecyclingBags(residentId));
      setRewardConfig(store.getRewardConfig());
      setUnlockedMilestones(store.getUnlockedMilestones(residentId));
      setSyncState(store.getSyncState());
    };

    syncLocalFromStore();
    store.syncWithBackend();

    const unsubscribe = store.subscribe(syncLocalFromStore);
    return unsubscribe;
  }, [residentId, leaderboardPeriod]);

  const handlePeriodChange = (newPeriod: LeaderboardPeriod) => {
    setLeaderboardPeriod(newPeriod);
    setLeaderboardEntries(store.getLeaderboard(newPeriod, residentId));
  };

  const handleRedeemReward = async (rewardId: string) => {
    const res = await store.redeemReward(residentId, rewardId);
    if (res.success) {
      showToast(`🎉 Reward Claimed! Voucher Code: ${res.redemption?.redemptionCode}`);
      setRedemptions(store.getRedemptions(residentId));
      setRewards(store.getRedeemableRewards());
    } else {
      showToast(`⚠️ ${res.error || 'Failed to redeem reward'}`);
    }
  };

  const weeklyLeaderboardEntry = store
    .getLeaderboard('weekly', residentId)
    .find((e) => e.residentId === residentId);
  const allTimeLeaderboardEntry = store
    .getLeaderboard('all_time', residentId)
    .find((e) => e.residentId === residentId);
  const userRank = weeklyLeaderboardEntry?.rank || 1;

  const handleSubmitWithdrawal = async (params: {
    amount: number;
    upiId: string;
    idempotencyKey: string;
  }): Promise<WithdrawalSubmitResult> => {
    setUpiId(params.upiId);
    const res = await store.withdrawMoney({
      residentId,
      amount: params.amount,
      upiId: params.upiId,
      idempotencyKey: params.idempotencyKey,
    });

    if (res.success && res.payout) {
      showToast(
        language === 'hi'
          ? `₹${params.amount.toFixed(2)} निकासी अनुरोध दर्ज (${res.payout.status})`
          : `Withdrawal ${res.payout.id} submitted (₹${params.amount.toFixed(2)} · Status: ${res.payout.status})`
      );
    }
    return res;
  };

  const openWithdrawModal = () => {
    setUpiModalOpen(true);
  };

  // Submit Complaint
  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintTitle.trim() || !complaintDescription.trim() || submittingComplaint) return;

    setSubmittingComplaint(true);
    try {
      const res = await store.createComplaint({
        residentId: profile.id,
        residentName: profile.name,
        residentPhone: profile.phone,
        residentAddress: profile.address,
        ward: profile.ward,
        category: complaintCategory,
        title: complaintTitle.trim(),
        description: complaintDescription.trim(),
        photoUrl: complaintPhoto || undefined,
        priority: complaintPriority,
      });

      if (res.success && res.complaint) {
        setNewComplaintModalOpen(false);
        setComplaintTitle('');
        setComplaintDescription('');
        setComplaintPhoto(null);
        showToast(
          language === 'hi'
            ? `शिकायत दर्ज: ${res.complaint.id}`
            : `Complaint submitted successfully: ${res.complaint.id}`
        );
      } else {
        showToast(`⚠️ ${res.error || 'Failed to submit complaint'}`);
      }
    } finally {
      setSubmittingComplaint(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const inlineUrl = reader.result as string;
        setComplaintPhoto(inlineUrl);
        const uploadedUrl = await uploadEcoLoopImage({
          file,
          dataUrl: inlineUrl,
          folder: 'complaints',
          ownerId: profile.id,
        });
        setComplaintPhoto(uploadedUrl);
      };
      reader.readAsDataURL(file);
    }
  };

  // Save profile edits
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      const res = await store.updateResidentProfile(profile.id, {
        name: editName,
        phone: editPhone,
        address: editAddress,
        apartment: editApartment,
      });
      if (res.success) {
        setEditProfileModalOpen(false);
        showToast(language === 'hi' ? 'प्रोफ़ाइल अपडेट की गई' : 'Profile synced across all devices');
      } else {
        showToast(`⚠️ ${res.error || 'Failed to update profile'}`);
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllNotifications = async () => {
    await store.markAllNotificationsRead();
    showToast('All notifications marked as read');
  };

  const purityStats = calculateResidentPurityStats(residentId);
  const perf = computeResidentPerformance({
    bags: recyclingBags,
    config: rewardConfig,
    resident: profile,
    payouts,
    savedMilestones: unlockedMilestones,
  });

  const handleSubmitBag = async (e: React.FormEvent) => {
    e.preventDefault();
    const weight = Number(bagFormWeight);
    if (!Number.isFinite(weight) || weight <= 0 || submittingBag) return;
    setSubmittingBag(true);
    try {
      const res = await store.submitRecyclingBag({
        residentId,
        bagColor: bagFormColor,
        wasteCategory: bagFormCategory,
        submittedWeightKg: weight,
        kioskName: bagFormKiosk.trim() || 'Indiranagar Smart Kiosk',
      });
      if (res.success && res.bag) {
        setSubmitBagModalOpen(false);
        showToast(`Bag ${res.bag.id} submitted (${weight.toFixed(1)} kg ${WASTE_CATEGORY_LABELS[bagFormCategory]}) · Pending worker verification`);
      } else {
        showToast(`⚠️ ${res.error || 'Failed to submit recycling bag.'}`);
      }
    } finally {
      setSubmittingBag(false);
    }
  };

  const displayTotalKg =
    perf.totalAcceptedWeightKg > 0
      ? Number(perf.totalAcceptedWeightKg.toFixed(1))
      : profile.id === 'RES-1042'
        ? computedTotalKg
        : profile.totalKgRecycled || 0;
  const displayAvgPurityPct =
    perf.totalBagsVerified > 0 ? perf.overallAveragePurityPct : purityStats.averagePurityPct;
  const displayCleanStreak =
    perf.totalBagsVerified > 0 ? perf.currentCleanStreak : profile.cleanStreak;
  const displayLifetimeEarnings =
    perf.totalBagsVerified > 0 ? perf.lifetimeEarningsInr : lifetimeEarnings;
  const computedCo2SavedKg = Number((displayTotalKg * 0.8).toFixed(1));

  // Unify 8-week purity chart & low-purity diagnostic feedback directly with real verified recyclingBags
  const weeklyPuritySeries =
    perf.purityTrend.length > 0
      ? perf.purityTrend.slice(-8).map((pt, idx) => ({
          week: `Wk ${idx + 1}`,
          weekHi: `सप्ताह ${idx + 1}`,
          purity: pt.purityPct,
          target: pt.targetPct,
        }))
      : purityStats.weeklyPurity;

  const latestChartPurityPct =
    weeklyPuritySeries.length > 0
      ? weeklyPuritySeries[weeklyPuritySeries.length - 1].purity
      : displayAvgPurityPct;

  const realLowPurityBags = recyclingBags
    .filter(
      (b) =>
        b.status === 'verified' &&
        ((b.purityPct ?? 100) < rewardConfig.cleanThresholdPct || (b.rejectedWeightKg ?? 0) > 0)
    )
    .sort((a, b) => (b.verifiedAt || b.submittedAt).localeCompare(a.verifiedAt || a.submittedAt))
    .slice(0, 3);

  const filteredComplaints = complaints.filter((c) => {
    if (complaintStatusFilter === 'all') return true;
    return c.status === complaintStatusFilter;
  });

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';
  const axisTickColor = darkMode ? '#94a3b8' : '#64748b';

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {feedbackToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-2xl transition-all dark:bg-white dark:text-slate-900">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 dark:text-emerald-600" />
          <span>{feedbackToast}</span>
        </div>
      )}

      {/* Header with Resident Identity and Action Buttons */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2E7D32]/30 bg-[#2E7D32]/10 px-2.5 py-0.5 text-xs font-bold text-[#2E7D32] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Home className="h-3.5 w-3.5" />
              <span>Resident Dashboard</span>
            </span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {profile.ward}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {language === 'hi' ? `नमस्ते, ${profile.name}` : `Namaste, ${profile.name}`}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {profile.address} · Clean Bag Streak: <span className="font-bold text-[#2E7D32] dark:text-emerald-400">{displayCleanStreak} bags</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Multi-Device Live Sync Badge */}
          <button
            type="button"
            onClick={() => store.syncWithBackend(true)}
            title="Click to force sync with central server"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${syncState.mode === 'realtime'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
              : syncState.mode === 'polling'
                ? 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300'
                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
              }`}
          >
            <Wifi className="h-3.5 w-3.5" />
            <span>
              {syncState.mode === 'realtime'
                ? `Live Sync · Rev #${syncState.revision}`
                : syncState.mode === 'polling'
                  ? `Auto Sync · Rev #${syncState.revision}`
                  : 'Reconnecting…'}
            </span>
          </button>

          {/* Submit Recycling Bag Button */}
          <button
            type="button"
            onClick={() => setSubmitBagModalOpen(true)}
            className="eco-btn inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" />
            <span>Submit Recycling Bag</span>
          </button>

          {/* Submit Request Button */}
          <button
            type="button"
            onClick={() => setNewComplaintModalOpen(true)}
            className="eco-btn inline-flex items-center gap-2 rounded-xl bg-[#2E7D32] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" />
            <span>New Complaint / Request</span>
          </button>

          {/* AI Demo Link */}
          <button
            type="button"
            onClick={onGoToAiDemo}
            className="eco-btn inline-flex items-center gap-2 rounded-xl border border-[#1565C0]/30 bg-[#1565C0]/10 px-3.5 py-2.5 text-xs font-bold text-[#1565C0] hover:bg-[#1565C0]/20 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300"
          >
            <Sparkles className="h-4 w-4" />
            <span>AI Bag Check Demo</span>
          </button>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <nav className="flex space-x-6 overflow-x-auto pb-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${activeTab === 'overview'
              ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
          >
            <Wallet className="h-4 w-4" />
            <span>Wallet & Waste Insights</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('leaderboard')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${activeTab === 'leaderboard'
              ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
          >
            <Trophy className="h-4 w-4 text-amber-500" />
            <span>Leaderboard & Rewards</span>
            <span className="rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[10px] font-extrabold">
              Rank #{userRank}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('complaints')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${activeTab === 'complaints'
              ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span>My Complaints & Requests ({complaints.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${activeTab === 'notifications'
              ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
          >
            <Bell className="h-4 w-4" />
            <span>Notifications</span>
            {unreadNotificationsCount > 0 && (
              <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${activeTab === 'profile'
              ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
              : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
          >
            <User className="h-4 w-4" />
            <span>My Profile & Settings</span>
          </button>
        </nav>
      </div>

      {/* ===================== TAB 1: OVERVIEW & WALLET ===================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Top Grid: Wallet Hero Card + 4 Stat Cards */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Wallet Card */}
            <InfoPopover
              className="xl:col-span-5"
              ariaLabel="Wallet balance summary details"
              content={
                <div className="space-y-1.5">
                  <div className="font-bold text-slate-900 dark:text-white">Wallet Breakdown</div>
                  <div className="flex justify-between"><span className="text-slate-500">Available Balance:</span><span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">₹{walletBalance.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Pending Bag Est.:</span><span className="font-mono font-bold">₹{perf.pendingRewardsInr.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Lifetime Earnings:</span><span className="font-mono font-bold">₹{displayLifetimeEarnings.toFixed(2)}</span></div>
                  <div className="border-t border-slate-200 pt-1 text-[11px] dark:border-slate-700">
                    <span className="text-slate-500 block">Last Transaction:</span>
                    {walletTransactions[0] ? (
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {walletTransactions[0].amount >= 0 ? '+' : ''}₹{walletTransactions[0].amount.toFixed(2)} · {new Date(walletTransactions[0].createdAt).toLocaleDateString('en-IN')}
                      </span>
                    ) : (
                      <span className="text-slate-400">No wallet transactions yet</span>
                    )}
                  </div>
                </div>
              }
            >
              <section className="eco-card flex h-full flex-col justify-between rounded-2xl bg-[#2E7D32] p-6 text-white shadow-sm">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-emerald-100">
                      <Wallet className="h-5 w-5" />
                      <span className="text-sm font-semibold">{t.walletTitle}</span>
                    </div>
                    <span className="text-xs font-medium text-emerald-100">
                      UPI Instant Payout
                    </span>
                  </div>

                  <div className="mt-5">
                    <p className="text-sm font-medium text-emerald-100">{t.availableBalance}</p>
                    <p className="font-mono-num mt-1 text-4xl font-bold tracking-tight">
                      ₹{walletBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    {reservedBalance > 0 && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-amber-100">
                        <Clock className="h-3.5 w-3.5" />
                        <span>
                          ₹{reservedBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} reserved in pending withdrawals
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-4 border-t border-white/20 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs text-emerald-100">{t.lifetimeEarnings}</p>
                    <p className="font-mono-num text-lg font-bold">
                      ₹{displayLifetimeEarnings.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <p className="text-[10px] text-emerald-100/90 font-medium">
                      {perf.totalBagsVerified} verified bags · {perf.totalAcceptedWeightKg.toFixed(1)} kg accepted · Pending est: ₹{perf.pendingRewardsInr.toFixed(0)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openWithdrawModal}
                    disabled={walletBalance <= 0}
                    className="group eco-btn inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#2E7D32] hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <IndianRupee className="h-4 w-4" />
                    <span>{t.withdrawUpi}</span>
                    <ArrowUpRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </button>
                </div>
              </section>
            </InfoPopover>

            {/* 4 Stat Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:col-span-7">
              <div className="eco-card flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-sm font-semibold">{t.statRecycled}</span>
                  <Scale className="h-5 w-5 text-[#1565C0] dark:text-blue-400" />
                </div>
                <div className="mt-3">
                  <p className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white">
                    {displayTotalKg} kg
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {perf.totalBagsVerified > 0
                      ? `${perf.totalAcceptedWeightKg.toFixed(1)} kg accepted · ${perf.totalRejectedWeightKg.toFixed(1)} kg contaminated`
                      : `${greenKg} kg Green · ${blueKg} kg Blue (=${computedTotalKg} kg)`}
                  </p>
                </div>
              </div>

              <InfoPopover
                align="right"
                ariaLabel="Purity percentage breakdown"
                content={
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-900 dark:text-white">Purity &amp; Reward Factor</div>
                    <div className="flex justify-between"><span className="text-slate-500">Avg Purity:</span><span className="font-mono font-bold">{displayAvgPurityPct.toFixed(1)}% ({perf.overallPurityCategory})</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Accepted Waste:</span><span className="font-mono text-emerald-700 dark:text-emerald-400">{perf.totalAcceptedWeightKg.toFixed(2)} kg</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Contaminated Waste:</span><span className="font-mono text-rose-600 dark:text-rose-400">{perf.totalRejectedWeightKg.toFixed(2)} kg</span></div>
                    <div className="flex justify-between border-t border-slate-200 pt-1 dark:border-slate-700">
                      <span className="text-slate-500">Applicable Multiplier:</span>
                      <span className="font-mono font-bold">{getPurityQualityFactor(displayAvgPurityPct, rewardConfig).label}</span>
                    </div>
                  </div>
                }
              >
                <div className="eco-card flex h-full cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span className="text-sm font-semibold">{t.statAvgPurity}</span>
                    <Award className="h-5 w-5 text-[#2E7D32] dark:text-emerald-400" />
                  </div>
                  <div className="mt-3">
                    <p className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white">
                      {displayAvgPurityPct.toFixed(1)}%
                    </p>
                    <p
                      className={`mt-1 text-xs font-medium ${
                        displayAvgPurityPct >= rewardConfig.excellentThresholdPct
                          ? 'text-[#2E7D32] dark:text-emerald-400'
                          : displayAvgPurityPct >= rewardConfig.averageThresholdPct
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {perf.totalBagsVerified > 0
                        ? `Weight-based avg · ${perf.totalCleanBags}/${perf.totalBagsVerified} clean bags`
                        : purityStats.payoutBandSummary}
                    </p>
                  </div>
                </div>
              </InfoPopover>

              <InfoPopover
                ariaLabel="Clean bag streak milestone breakdown"
                content={
                  <div className="space-y-1.5">
                    <div className="font-bold text-slate-900 dark:text-white">Clean Streak Milestone</div>
                    <div className="flex justify-between"><span className="text-slate-500">Current Streak:</span><span className="font-mono font-bold">{displayCleanStreak} bags</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Longest Streak:</span><span className="font-mono font-bold">{perf.longestCleanStreak} bags</span></div>
                    <div className="flex justify-between"><span className="text-slate-500">Next Badge:</span><span className="font-mono font-bold text-amber-600">{STREAK_MILESTONES.find((m) => m > displayCleanStreak) ?? 50} clean bags</span></div>
                    <div className="flex justify-between border-t border-slate-200 pt-1 dark:border-slate-700">
                      <span className="text-slate-500">Bags Required:</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {Math.max(0, (STREAK_MILESTONES.find((m) => m > displayCleanStreak) ?? 50) - displayCleanStreak)} remaining
                      </span>
                    </div>
                  </div>
                }
              >
                <div className="eco-card flex h-full cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span className="text-sm font-semibold">{t.statStreak}</span>
                    <Flame className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="mt-3">
                    <p className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white">
                      {displayCleanStreak}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {t.streakUnit} ({rewardConfig.cleanThresholdPct}%+ purity · Best: {perf.longestCleanStreak})
                    </p>
                  </div>
                </div>
              </InfoPopover>

              <div className="eco-card flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-sm font-semibold">{t.statCo2}</span>
                  <Leaf className="h-5 w-5 text-[#2E7D32] dark:text-emerald-400" />
                </div>
                <div className="mt-3">
                  <p className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white">
                    {computedCo2SavedKg} kg
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t.landfillSub}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Community Recycling Standing & Rewards Highlight Card */}
          <div className="rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-r from-emerald-50 via-white to-amber-50 p-5 shadow-sm dark:border-emerald-500/30 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/40">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600 ring-2 ring-amber-400/30 dark:bg-amber-950/50 dark:text-amber-400 dark:ring-amber-500/30">
                  <Trophy className="h-7 w-7" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border dark:border-emerald-800/60">
                      ★ Society Leaderboard
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 dark:border dark:border-amber-800/60">
                      Rank #{userRank} in {profile.society || 'Indiranagar'}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {weeklyLeaderboardEntry?.points ?? profile.pointsWeekly} weekly pts ·{' '}
                    {allTimeLeaderboardEntry?.points ?? profile.pointsAllTime} all-time pts
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {displayTotalKg} kg verified recycled · {certificates.length} Appreciation Certificates Conferred
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('leaderboard')}
                  className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <Trophy className="h-4 w-4" />
                  <span>View Leaderboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCertificatesModalOpen(true)}
                  className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 shadow-sm transition hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-300 hover:dark:bg-amber-900/40"
                >
                  <Award className="h-4 w-4" />
                  <span>Continuous Cleaning Certificates ({certificates.length})</span>
                </button>
              </div>
            </div>
          </div>

          {/* Dedicated My Recycling Performance Section */}
          <MyRecyclingPerformance
            perf={perf}
            bags={recyclingBags}
            config={rewardConfig}
            reservedBalance={reservedBalance}
            darkMode={darkMode}
            onOpenSubmitBag={() => setSubmitBagModalOpen(true)}
          />

          {/* Middle Row: Verified Purity Progression (Last 8 Bags/Weeks) + Low-Purity Diagnostics */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {t.purityChartTitle}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Synced with verified bag history (Clean ≥{rewardConfig.cleanThresholdPct}%)
                  </p>
                </div>
                <span className="font-mono-num text-sm font-semibold text-[#2E7D32] dark:text-emerald-400">
                  Wk {weeklyPuritySeries.length}: {latestChartPurityPct.toFixed(1)}% (Avg {displayAvgPurityPct.toFixed(1)}%)
                </span>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={weeklyPuritySeries}
                    margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                    <XAxis
                      dataKey="week"
                      tick={{ fill: axisTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[30, 100]}
                      tick={{ fill: axisTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                        borderColor: darkMode ? '#1e293b' : '#e2e8f0',
                        borderRadius: '12px',
                        color: darkMode ? '#f8fafc' : '#0f172a',
                        fontSize: '13px',
                      }}
                      formatter={(v) => [`${v}%`, 'Purity']}
                    />
                    <ReferenceLine
                      y={rewardConfig.cleanThresholdPct}
                      stroke="#2E7D32"
                      strokeDasharray="4 4"
                      label={{
                        value: `${rewardConfig.cleanThresholdPct}% Clean Bonus`,
                        position: 'insideTopLeft',
                        fill: darkMode ? '#4ade80' : '#2E7D32',
                        fontSize: 11,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="purity"
                      stroke="#2E7D32"
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#2E7D32' }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Why Was My Purity Low Feedback (Live from verified contaminated bags) */}
            <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {t.whyLowTitle}
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Worker verification notes from your bags with rejected/contaminated fractions
                </p>

                <div className="mt-4 space-y-3">
                  {realLowPurityBags.length > 0 ? (
                    realLowPurityBags.map((bag) => {
                      const pct = bag.purityPct ?? 100;
                      const loss = Number((100 - pct).toFixed(1));
                      return (
                        <div
                          key={bag.id}
                          className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/60 dark:bg-amber-950/30"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-500 dark:text-slate-400">
                              {new Date(bag.verifiedAt || bag.submittedAt).toLocaleDateString('en-IN')} · {bag.id}
                            </span>
                            <span className="font-mono-num font-bold text-amber-700 dark:text-amber-300">
                              -{loss}% ({pct.toFixed(1)}% purity)
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                            {WASTE_CATEGORY_LABELS[bag.wasteCategory]} ({bag.bagColor.toUpperCase()} Bag) · {(bag.rejectedWeightKg ?? 0).toFixed(2)} kg contaminated
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {bag.verificationNotes || 'Separate dry recyclables cleanly from wet or soiled items to earn clean streak bonuses.'}
                          </p>
                        </div>
                      );
                    })
                  ) : (
                    RESIDENT_PURITY_ISSUES.map((issue) => (
                      <div
                        key={issue.id}
                        className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900/60 dark:bg-amber-950/30"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-500 dark:text-slate-400">
                            {issue.depositDate}
                          </span>
                          <span className="font-mono-num font-bold text-amber-700 dark:text-amber-300">
                            -{issue.purityDropPct}% purity
                          </span>
                        </div>
                        <p className="mt-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                          {language === 'hi' ? issue.wrongItemHi : issue.wrongItemEn}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {language === 'hi' ? issue.feedbackHi : issue.feedbackEn}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Active Admin-Configured Recycling Reward Rates Banner */}
          <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50/80 via-teal-50/60 to-blue-50/80 p-4 dark:border-emerald-900/50 dark:from-emerald-950/30 dark:via-slate-900 dark:to-blue-950/30 shadow-2xs">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2E7D32] text-white font-extrabold text-sm shadow-xs shrink-0">
                  ₹
                </span>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Official Recycling Payout Formula (Amount × Purity Quality)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ≥{rewardConfig.excellentThresholdPct}% Full Pay (1.0×) · 60–89% Half Pay (0.5×) · {rewardConfig.rewardEligibilityMinPurityPct}–59% Minimal Pay (0.1×) · &lt;{rewardConfig.rewardEligibilityMinPurityPct}% Rejected (₹0)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2 rounded-xl bg-white/90 px-3 py-1.5 border border-emerald-200 dark:bg-slate-800 dark:border-emerald-900/60 shadow-2xs">
                  <span className="h-3 w-3 rounded-full bg-[#2E7D32] shrink-0" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Green Bag (Wet):
                  </span>
                  <span className="font-mono font-extrabold text-[#2E7D32] dark:text-emerald-400 text-xs">
                    ₹{rewardConfig.greenBagRateInrPerKg.toFixed(2)} / kg
                  </span>
                </div>

                <div className="flex items-center gap-2 rounded-xl bg-white/90 px-3 py-1.5 border border-blue-200 dark:bg-slate-800 dark:border-blue-900/60 shadow-2xs">
                  <span className="h-3 w-3 rounded-full bg-[#1565C0] shrink-0" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Blue Bag (Dry):
                  </span>
                  <span className="font-mono font-extrabold text-[#1565C0] dark:text-blue-400 text-xs">
                    ₹{rewardConfig.blueBagRateInrPerKg.toFixed(2)} / kg
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Withdrawals & Wallet Audit Ledger (Live Multi-Device Synced) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="h-5 w-5 text-[#2E7D32] dark:text-emerald-400" />
                  <span>Withdrawal Requests &amp; Audit Ledger ({payouts.length})</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time synchronized UPI withdrawal statuses and immutable balance transitions
                </p>
              </div>
              <button
                type="button"
                onClick={() => store.syncWithBackend(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh Ledger</span>
              </button>
            </div>

            {payouts.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No UPI withdrawals submitted yet. Use "Withdraw to UPI" above when ready.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-3 pr-4">Payout ID &amp; Time</th>
                      <th className="px-4 py-3">Destination UPI</th>
                      <th className="px-4 py-3">UTR / Ref</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="py-3 pl-4 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {payouts.map((p) => {
                      const stBadge: Record<WithdrawalStatus, string> = {
                        pending: 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
                        approved: 'bg-indigo-50 text-indigo-800 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
                        processing: 'bg-blue-50 text-blue-800 border border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
                        completed: 'bg-emerald-50 text-[#2E7D32] border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
                        rejected: 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
                        failed: 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
                      };
                      return (
                        <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="py-3 pr-4">
                            <p className="font-mono text-xs font-bold text-slate-900 dark:text-white">{p.id}</p>
                            <p className="text-[11px] text-slate-400">
                              {new Date(p.createdAt || p.timestamp).toLocaleString()}
                            </p>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                            {p.upiId}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                            {p.utr}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold capitalize ${stBadge[p.status]}`}>
                              {p.status}
                            </span>
                            {(p.reviewNote || p.failureReason) && (
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {p.reviewNote || p.failureReason}
                              </p>
                            )}
                          </td>
                          <td className="font-mono-num py-3 pl-4 text-right font-bold text-slate-900 dark:text-white">
                            ₹{p.amount.toFixed(2)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {walletTransactions.length > 0 && (
              <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                  Immutable Wallet Audit Trail ({walletTransactions.length})
                </h3>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {walletTransactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                    >
                      <div>
                        <p className="font-bold text-slate-800 dark:text-slate-200">
                          {tx.type.replace('_', ' ').toUpperCase()}{' '}
                          <span className="font-mono text-[10px] text-slate-400">({tx.id})</span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tx.reason || tx.referenceId}
                        </p>
                      </div>
                      <div className="text-right font-mono">
                        <span
                          className={`font-extrabold ${tx.amount < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                        >
                          {tx.amount >= 0 ? `+₹${tx.amount.toFixed(2)}` : `-₹${Math.abs(tx.amount).toFixed(2)}`}
                        </span>
                        <p className="text-[10px] text-slate-400">
                          ₹{tx.previousBalance.toFixed(2)} → ₹{tx.resultingBalance.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================== TAB: SOCIETY LEADERBOARD & REWARDS ===================== */}
      {activeTab === 'leaderboard' && (
        <Leaderboard
          currentResidentId={residentId}
          leaderboardEntries={leaderboardEntries}
          period={leaderboardPeriod}
          onPeriodChange={handlePeriodChange}
          pointsConfig={pointsConfig}
          scoringConfig={scoringConfig}
          onOpenCertificates={() => setCertificatesModalOpen(true)}
        />
      )}

      {/* ===================== TAB 2: MY COMPLAINTS & REQUESTS ===================== */}
      {activeTab === 'complaints' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                My Reported Issues & Service Requests ({complaints.length})
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Track real-time progress, worker dispatch, and completion proof for your community
              </p>
            </div>

            <div className="flex items-center gap-2">
              {/* Filter */}
              <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(['all', 'pending', 'in_progress', 'resolved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setComplaintStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize transition-colors ${complaintStatusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                      }`}
                  >
                    {st === 'all' ? 'All' : st.replace('_', ' ')}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setNewComplaintModalOpen(true)}
                className="rounded-xl bg-[#2E7D32] px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
              >
                + New Request
              </button>
            </div>
          </div>

          {filteredComplaints.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                No requests found in this category
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                You can submit a kiosk malfunction, bag roll refill, or deposit issue anytime.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredComplaints.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {item.id}
                        </span>
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {item.category}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${item.status === 'resolved'
                            ? 'bg-emerald-100 text-[#2E7D32] dark:bg-emerald-950/60 dark:text-emerald-300'
                            : item.status === 'in_progress'
                              ? 'bg-blue-100 text-[#1565C0] dark:bg-blue-950/60 dark:text-blue-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                        >
                          {item.status.replace('_', ' ')}
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {item.description}
                      </p>
                    </div>

                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Reported {new Date(item.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  {/* Interactive Status Progression Stepper */}
                  <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs">
                      {/* Step 1: Submitted */}
                      <div className="flex items-center gap-2 text-[#2E7D32] dark:text-emerald-400 font-bold">
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#2E7D32] text-white">
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                        <span>Submitted</span>
                      </div>

                      <div
                        className={`h-0.5 flex-1 mx-2 ${item.assignedWorkerId || item.status === 'in_progress' || item.status === 'resolved'
                          ? 'bg-[#2E7D32]'
                          : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                      />

                      {/* Step 2: Assigned */}
                      <div
                        className={`flex items-center gap-2 font-bold ${item.assignedWorkerId || item.status === 'in_progress' || item.status === 'resolved'
                          ? 'text-[#2E7D32] dark:text-emerald-400'
                          : 'text-slate-400'
                          }`}
                      >
                        <div
                          className={`flex h-6 w-6 items-center justify-center rounded-full ${item.assignedWorkerId || item.status === 'in_progress' || item.status === 'resolved'
                            ? 'bg-[#2E7D32] text-white'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800'
                            }`}
                        >
                          <Truck className="h-3.5 w-3.5" />
                        </div>
                        <span>Assigned to Staff</span>
                      </div>

                      <div
                        className={`h-0.5 flex-1 mx-2 ${item.status === 'resolved' ? 'bg-[#2E7D32]' : 'bg-slate-200 dark:bg-slate-700'
                          }`}
                      />

                      {/* Step 3: Resolved */}
                      <div
                        className={`flex items-center gap-2 font-bold ${item.status === 'resolved'
                          ? 'text-[#2E7D32] dark:text-emerald-400'
                          : 'text-slate-400'
                          }`}
                      >
                        <div
                          className={`flex h-6 w-6 items-center justify-center rounded-full ${item.status === 'resolved'
                            ? 'bg-[#2E7D32] text-white'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800'
                            }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </div>
                        <span>Resolved</span>
                      </div>
                    </div>
                  </div>

                  {/* Worker Information & Progress Notes */}
                  {item.assignedWorkerName && (
                    <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/60 p-3 text-xs text-blue-950 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
                      <div className="flex items-center justify-between font-bold">
                        <div className="flex items-center gap-1.5">
                          <Truck className="h-4 w-4 text-[#1565C0] dark:text-blue-400" />
                          <span>Assigned Field Partner: {item.assignedWorkerName} ({item.assignedWorkerId})</span>
                        </div>
                      </div>
                      {item.workerNotes && (
                        <p className="mt-1.5 leading-relaxed text-blue-900 dark:text-blue-300">
                          <span className="font-bold">Staff Update:</span> "{item.workerNotes}"
                        </p>
                      )}
                    </div>
                  )}

                  {/* Completion Proof Photo if Available */}
                  {item.completionProofPhoto && (
                    <div className="mt-3 flex items-center gap-3">
                      <span className="text-xs font-semibold text-slate-500">Resolution Proof:</span>
                      <img
                        src={item.completionProofPhoto}
                        alt="Completion Proof"
                        className="h-14 w-24 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ===================== TAB 3: NOTIFICATIONS ===================== */}
      {activeTab === 'notifications' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Notification Center ({notifications.length})
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Alerts on worker dispatch, UPI reward credits, and complaint status updates
              </p>
            </div>
            {unreadNotificationsCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllNotifications}
                className="text-xs font-bold text-[#2E7D32] hover:underline dark:text-emerald-400"
              >
                Mark all as read
              </button>
            )}
          </div>

          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  store.markNotificationAsRead(n.id);
                  if (n.type === 'complaint_assigned' || n.type === 'complaint_created') {
                    setActiveTab('complaints');
                  } else if (n.type === 'points_credited' || n.type === 'certificate_issued') {
                    setActiveTab('leaderboard');
                  } else {
                    setActiveTab('overview');
                  }
                }}
                className={`eco-slide-in eco-card group cursor-pointer rounded-xl border p-4 ${n.read
                  ? 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                  : 'border-emerald-300 border-l-4 border-l-[#2E7D32] bg-emerald-50/50 text-slate-900 dark:border-emerald-900/60 dark:bg-emerald-950/20 dark:text-white font-semibold'
                  }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {!n.read && (
                      <span className="h-2 w-2 rounded-full bg-[#2E7D32] dark:bg-emerald-400" />
                    )}
                    <h3 className="text-sm font-bold">{n.title}</h3>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {new Date(n.timestamp).toLocaleDateString()}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                <p className="mt-1.5 text-[10px] font-semibold text-[#2E7D32] opacity-0 transition-opacity duration-200 group-hover:opacity-100 dark:text-emerald-400">
                  Click to view details →
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ===================== TAB 4: PROFILE & SETTINGS ===================== */}
      {activeTab === 'profile' && (
        <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Household Profile & Enrolment Details
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Manage your resident contact info, address, and verified UPI payment account
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditName(profile.name);
                setEditPhone(profile.phone);
                setEditAddress(profile.address);
                setEditApartment(profile.apartment);
                setEditProfileModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Edit2 className="h-4 w-4" />
              <span>Edit Details</span>
            </button>
          </div>

          <div className="max-w-2xl rounded-2xl border border-slate-200 bg-slate-50/50 p-6 dark:border-slate-800 dark:bg-slate-800/30">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Full Name:</span>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{profile.name}</p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Resident ID:</span>
                <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 dark:text-white">{profile.id}</p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Phone Number:</span>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{profile.phone}</p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Registered Email:</span>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{profile.email}</p>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500 dark:text-slate-400">Address / Flat Details:</span>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{profile.address}</p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Municipal Ward:</span>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{profile.ward}</p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Active Streak:</span>
                <p className="mt-0.5 text-sm font-bold text-[#2E7D32] dark:text-emerald-400">{profile.cleanStreak} clean bags in a row</p>
              </div>
            </div>

            {/* Privacy Controls */}
            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Community Leaderboard Privacy Control
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Phone numbers, email addresses, and full street addresses are strictly private and never shown on public leaderboards.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const updatedVal = !profile.privacyHideFlat;
                  const res = await store.updateResidentProfile(residentId, { privacyHideFlat: updatedVal });
                  if (res.success) {
                    showToast(updatedVal ? 'Flat number hidden on leaderboard' : 'Flat number visible on leaderboard');
                  } else {
                    showToast(`⚠️ ${res.error || 'Failed to update setting'}`);
                  }
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${profile.privacyHideFlat
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                  : 'bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
              >
                <span>{profile.privacyHideFlat ? '🛡️ Flat Hidden ("Flat Protected")' : 'Visible: ' + (profile.apartment || 'Flat')}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ===================== SUBMIT NEW COMPLAINT MODAL ===================== */}
      {newComplaintModalOpen && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="eco-modal-panel w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Submit Service Request / Issue
              </h3>
              <button
                type="button"
                onClick={() => setNewComplaintModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitComplaint} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Issue Category *
                </label>
                <select
                  value={complaintCategory}
                  onChange={(e) => setComplaintCategory(e.target.value as ComplaintCategory)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="Kiosk Machine Offline / Full">Kiosk Machine Offline / Full</option>
                  <option value="Community Bin Overflowing">Community Bin Overflowing</option>
                  <option value="Damaged / Missing Bag Rolls">Damaged / Missing Bag Rolls</option>
                  <option value="Purity Score Dispute">Purity Score Dispute</option>
                  <option value="Illegal Dumping in Ward">Illegal Dumping in Ward</option>
                  <option value="General Inquiry / Other">General Inquiry / Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Subject / Summary *
                </label>
                <input
                  type="text"
                  required
                  value={complaintTitle}
                  onChange={(e) => setComplaintTitle(e.target.value)}
                  placeholder="e.g. Society kiosk dispenser is out of green bags"
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Detailed Description *
                </label>
                <textarea
                  rows={3}
                  required
                  value={complaintDescription}
                  onChange={(e) => setComplaintDescription(e.target.value)}
                  placeholder="Provide specific details, bag count, or kiosk location..."
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Urgency / Priority
                </label>
                <select
                  value={complaintPriority}
                  onChange={(e) => setComplaintPriority(e.target.value as ComplaintPriority)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="low">Low (General)</option>
                  <option value="medium">Medium (Standard)</option>
                  <option value="high">High (Pickup Waiting)</option>
                  <option value="urgent">Urgent (Overflowing / Blocked)</option>
                </select>
              </div>

              {/* Photo Upload Option */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Attach Photo (Optional)
                </label>
                <div className="mt-1.5 flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Camera className="h-4 w-4" />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handlePhotoUpload}
                    />
                  </label>
                  {complaintPhoto && (
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                      Photo attached!
                    </span>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewComplaintModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingComplaint}
                  className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submittingComplaint ? 'Submitting…' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== EDIT PROFILE MODAL ===================== */}
      {editProfileModalOpen && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="eco-modal-panel w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Edit Household Profile
              </h3>
              <button
                type="button"
                onClick={() => setEditProfileModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Phone Number
                </label>
                <input
                  type="tel"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Address / Flat Details
                </label>
                <input
                  type="text"
                  required
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditProfileModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
                >
                  {savingProfile ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== SECURE NPCI-VERIFIED UPI PAYOUT GATEWAY ===================== */}
      <SecureUpiCheckoutModal
        isOpen={upiModalOpen}
        onClose={() => setUpiModalOpen(false)}
        walletBalance={walletBalance}
        residentName={profile.name}
        initialUpiId={upiId}
        language={language}
        onSubmitWithdrawal={handleSubmitWithdrawal}
      />

      {/* Submit Recycling Bag Modal */}
      {submitBagModalOpen && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="eco-modal-panel w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Submit Recycling Bag
              </h3>
              <button
                type="button"
                onClick={() => setSubmitBagModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitBag} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Bag Stream Color
                </label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBagFormColor('blue')}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      bagFormColor === 'blue'
                        ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Blue Bag (₹{rewardConfig.blueBagRateInrPerKg}/kg · Dry)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBagFormColor('green')}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      bagFormColor === 'green'
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200'
                        : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    Green Bag (₹{rewardConfig.greenBagRateInrPerKg}/kg · Wet)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Primary Contents (For Weight Tracking Only)
                </label>
                <select
                  value={bagFormCategory}
                  onChange={(e) => setBagFormCategory(e.target.value as WasteMaterialCategory)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {WASTE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {WASTE_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Estimated Bag Weight (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="100"
                  required
                  value={bagFormWeight}
                  onChange={(e) => setBagFormWeight(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Drop-Off Kiosk / Collection Point
                </label>
                <input
                  type="text"
                  required
                  value={bagFormKiosk}
                  onChange={(e) => setBagFormKiosk(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="rounded-xl bg-blue-50/70 p-3 text-[11px] text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
                Rewards &amp; purity % are calculated automatically after worker verification on the scale. Pending bags do not affect your Clean Bag Streak.
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmitBagModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingBag}
                  className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submittingBag ? 'Submitting…' : 'Submit Bag'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Official Certificates Modal */}
      <CertificatesModal
        isOpen={certificatesModalOpen}
        onClose={() => setCertificatesModalOpen(false)}
        certificates={certificates}
        residentName={profile.name}
      />

      {/* Rewards & Incentives Store Modal */}
      <RewardsStoreModal
        isOpen={rewardsModalOpen}
        onClose={() => setRewardsModalOpen(false)}
        availablePoints={profile.pointsAllTime || 0}
        rewards={rewards}
        redemptions={redemptions}
        onRedeem={handleRedeemReward}
      />
    </div>
  );
};
