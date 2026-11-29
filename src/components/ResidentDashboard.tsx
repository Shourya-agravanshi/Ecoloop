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
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  Truck,
  Upload,
  User,
  Wallet,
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
  getPurityBand,
  RESIDENT_8WEEK_PURITY,
  RESIDENT_DEPOSITS,
  RESIDENT_PURITY_ISSUES,
} from '../data/mockData';
import { TRANSLATIONS } from '../i18n';
import { authService } from '../services/auth';
import { store } from '../services/store';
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
  PointsRuleConfig,
  RedeemableReward,
  ResidentProfile,
  RewardRedemption,
} from '../types';
import { Leaderboard } from './Leaderboard';
import { CertificatesModal } from './CertificatesModal';
import { RewardsStoreModal } from './RewardsStoreModal';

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

  // State from store
  const [profile, setProfile] = useState<ResidentProfile>(
    store.getResidentById(residentId) || store.getResidents()[0]
  );
  const [complaints, setComplaints] = useState<Complaint[]>(
    store.getComplaintsForResident(residentId)
  );
  const [notifications, setNotifications] = useState<AppNotification[]>(
    store.getNotifications('resident', residentId)
  );

  // Gamification & Rewards state
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<LeaderboardPeriod>('weekly');
  const [leaderboardEntries, setLeaderboardEntries] = useState<LeaderboardEntry[]>(
    store.getLeaderboard('weekly', residentId)
  );
  const [certificates, setCertificates] = useState<CertificateRecord[]>(
    store.getResidentCertificates(residentId)
  );
  const [rewards, setRewards] = useState<RedeemableReward[]>(
    store.getRedeemableRewards()
  );
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>(
    store.getRedemptions(residentId)
  );
  const [pointsConfig, setPointsConfig] = useState<PointsRuleConfig[]>(
    store.getPointsConfig()
  );
  const [certificatesModalOpen, setCertificatesModalOpen] = useState(false);
  const [rewardsModalOpen, setRewardsModalOpen] = useState(false);

  // Wallet & Deposit state
  const [walletBalance, setWalletBalance] = useState<number>(profile?.walletBalance || 1485.5);
  const [lifetimeEarnings, setLifetimeEarnings] = useState<number>(profile?.lifetimeEarnings || 6840.0);
  const [bagFilter, setBagFilter] = useState<'all' | BagColor>('all');

  // UPI Modal state
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [upiId, setUpiId] = useState('priya.sharma@okicici');
  const [withdrawAmount, setWithdrawAmount] = useState('500');
  const [upiSuccessMsg, setUpiSuccessMsg] = useState<string | null>(null);

  // New Complaint Modal state
  const [newComplaintModalOpen, setNewComplaintModalOpen] = useState(false);
  const [complaintCategory, setComplaintCategory] = useState<ComplaintCategory>('Missed Doorstep Pickup');
  const [complaintTitle, setComplaintTitle] = useState('');
  const [complaintDescription, setComplaintDescription] = useState('');
  const [complaintPriority, setComplaintPriority] = useState<ComplaintPriority>('medium');
  const [complaintPhoto, setComplaintPhoto] = useState<string | null>(null);

  // Complaint Filter
  const [complaintStatusFilter, setComplaintStatusFilter] = useState<'all' | ComplaintStatus>('all');

  // Edit Profile Modal
  const [editProfileModalOpen, setEditProfileModalOpen] = useState(false);
  const [editName, setEditName] = useState(profile.name);
  const [editPhone, setEditPhone] = useState(profile.phone);
  const [editAddress, setEditAddress] = useState(profile.address);
  const [editApartment, setEditApartment] = useState(profile.apartment);

  // Toast feedback
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), 3500);
  };

  useEffect(() => {
    const unsubscribe = store.subscribe(() => {
      const p = store.getResidentById(residentId) || store.getResidents()[0];
      setProfile(p);
      setComplaints(store.getComplaintsForResident(residentId));
      setNotifications(store.getNotifications('resident', residentId));
      setLeaderboardEntries(store.getLeaderboard(leaderboardPeriod, residentId));
      setCertificates(store.getResidentCertificates(residentId));
      setRewards(store.getRedeemableRewards());
      setRedemptions(store.getRedemptions(residentId));
      setPointsConfig(store.getPointsConfig());
    });
    return unsubscribe;
  }, [residentId, leaderboardPeriod]);

  const handlePeriodChange = (newPeriod: LeaderboardPeriod) => {
    setLeaderboardPeriod(newPeriod);
    setLeaderboardEntries(store.getLeaderboard(newPeriod, residentId));
  };

  const handleRedeemReward = (rewardId: string) => {
    const res = store.redeemReward(residentId, rewardId);
    if (res.success) {
      showToast(`🎉 Reward Claimed! Voucher Code: ${res.redemption?.redemptionCode}`);
      setRedemptions(store.getRedemptions(residentId));
      setRewards(store.getRedeemableRewards());
    } else {
      showToast(`⚠️ ${res.error || 'Failed to redeem reward'}`);
    }
  };

  const userRank = leaderboardEntries.find((e) => e.residentId === residentId)?.rank || 2;

  const handleWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(withdrawAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > walletBalance) {
      return;
    }
    const newBal = Number((walletBalance - amount).toFixed(2));
    setWalletBalance(newBal);
    store.updateResidentProfile(residentId, { walletBalance: newBal });
    setUpiSuccessMsg(
      language === 'hi'
        ? `₹${amount.toFixed(2)} सफलतापूर्वक ${upiId} पर भेजा गया।`
        : `₹${amount.toFixed(2)} sent instantly to ${upiId}.`
    );
  };

  const openWithdrawModal = () => {
    setUpiSuccessMsg(null);
    setWithdrawAmount(Math.min(500, Math.floor(walletBalance)).toString());
    setUpiModalOpen(true);
  };

  // Submit Complaint
  const handleSubmitComplaint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintTitle.trim() || !complaintDescription.trim()) return;

    const created = store.createComplaint({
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

    setNewComplaintModalOpen(false);
    setComplaintTitle('');
    setComplaintDescription('');
    setComplaintPhoto(null);

    showToast(
      language === 'hi'
        ? `शिकायत दर्ज: ${created.id}`
        : `Complaint submitted successfully: ${created.id}`
    );
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setComplaintPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // Save profile edits
  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    store.updateResidentProfile(profile.id, {
      name: editName,
      phone: editPhone,
      address: editAddress,
      apartment: editApartment,
    });
    setEditProfileModalOpen(false);
    showToast(language === 'hi' ? 'प्रोफ़ाइल अपडेट की गई' : 'Profile information updated');
  };

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const handleMarkAllNotifications = () => {
    store.markAllNotificationsRead('resident', residentId);
    showToast('All notifications marked as read');
  };

  const filteredDeposits = RESIDENT_DEPOSITS.filter((d) =>
    bagFilter === 'all' ? true : d.bagColor === bagFilter
  );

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
            {profile.address} · Clean Bag Streak: <span className="font-bold text-[#2E7D32] dark:text-emerald-400">{profile.cleanStreak} bags</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Submit Request Button */}
          <button
            type="button"
            onClick={() => setNewComplaintModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2E7D32] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" />
            <span>New Complaint / Request</span>
          </button>

          {/* AI Demo Link */}
          <button
            type="button"
            onClick={onGoToAiDemo}
            className="inline-flex items-center gap-2 rounded-xl border border-[#1565C0]/30 bg-[#1565C0]/10 px-3.5 py-2.5 text-xs font-bold text-[#1565C0] hover:bg-[#1565C0]/20 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-300"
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
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'overview'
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
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'leaderboard'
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
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'complaints'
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
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'notifications'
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
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'profile'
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
            <section className="flex flex-col justify-between rounded-2xl bg-[#2E7D32] p-6 text-white shadow-sm xl:col-span-5">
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
                </div>
              </div>

              <div className="mt-6 flex flex-col gap-4 border-t border-white/20 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs text-emerald-100">{t.lifetimeEarnings}</p>
                  <p className="font-mono-num text-lg font-bold">
                    ₹{lifetimeEarnings.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openWithdrawModal}
                  disabled={walletBalance <= 0}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#2E7D32] transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <IndianRupee className="h-4 w-4" />
                  <span>{t.withdrawUpi}</span>
                  <ArrowUpRight className="h-4 w-4" />
                </button>
              </div>
            </section>

            {/* 4 Stat Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:col-span-7">
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-sm font-semibold">{t.statRecycled}</span>
                  <Scale className="h-5 w-5 text-[#1565C0] dark:text-blue-400" />
                </div>
                <div className="mt-3">
                  <p className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white">
                    142.8 kg
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    84.2 kg Green · 58.6 kg Blue
                  </p>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-sm font-semibold">{t.statAvgPurity}</span>
                  <Award className="h-5 w-5 text-[#2E7D32] dark:text-emerald-400" />
                </div>
                <div className="mt-3">
                  <p className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white">
                    88.4%
                  </p>
                  <p className="mt-1 text-xs font-medium text-[#2E7D32] dark:text-emerald-400">
                    +14% vs last month
                  </p>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-sm font-semibold">{t.statStreak}</span>
                  <Flame className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="mt-3">
                  <p className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white">
                    {profile.cleanStreak}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {t.streakUnit} (90%+ purity)
                  </p>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-sm font-semibold">{t.statCo2}</span>
                  <Leaf className="h-5 w-5 text-[#2E7D32] dark:text-emerald-400" />
                </div>
                <div className="mt-3">
                  <p className="font-mono-num text-3xl font-bold text-slate-900 dark:text-white">
                    114.2 kg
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
                    {profile.pointsWeekly} pts earned this week · {profile.pointsAllTime} total points
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {profile.totalKgRecycled} kg verified recycled · {certificates.length} Appreciation Certificates Conferred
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
                  <span>Certificates ({certificates.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRewardsModalOpen(true)}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 hover:dark:bg-slate-800"
                >
                  <Gift className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Redeem Rewards</span>
                </button>
              </div>
            </div>
          </div>

          {/* Middle Row: 8-Week Purity Chart + Why Was My Purity Low? */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {t.purityChartTitle}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {t.purityChartSub}
                  </p>
                </div>
                <span className="font-mono-num text-sm font-semibold text-[#2E7D32] dark:text-emerald-400">
                  Week 8: 95%
                </span>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={RESIDENT_8WEEK_PURITY}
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
                      domain={[50, 100]}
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
                      y={90}
                      stroke="#2E7D32"
                      strokeDasharray="4 4"
                      label={{
                        value: '90% Full Reward',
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

            {/* Why Was My Purity Low Feedback */}
            <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
              <div>
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {t.whyLowTitle}
                  </h2>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t.whyLowSub}
                </p>

                <div className="mt-4 space-y-3">
                  {RESIDENT_PURITY_ISSUES.map((issue) => (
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
                      <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#1565C0] dark:text-blue-400">
                        <ArrowRight className="h-3.5 w-3.5" />
                        <span>{t.moveToBlue}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Recent Bag Deposits Table */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t.depositHistoryTitle}
              </h2>

              <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(['all', 'green', 'blue'] as const).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setBagFilter(filter)}
                    className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                      bagFilter === filter
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {filter === 'all'
                      ? t.filterAll
                      : filter === 'green'
                      ? t.filterGreen
                      : t.filterBlue}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-3 pr-4">{t.colDate}</th>
                    <th className="px-4 py-3">{t.colBag}</th>
                    <th className="px-4 py-3 text-right">{t.colWeight}</th>
                    <th className="px-4 py-3 text-right">{t.colPurity}</th>
                    <th className="px-4 py-3">{t.colBand}</th>
                    <th className="py-3 pl-4 text-right">{t.colReward}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredDeposits.map((record) => {
                    const bandInfo = getPurityBand(record.purityPct);
                    return (
                      <tr
                        key={record.id}
                        className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <td className="py-3.5 pr-4">
                          <p className="font-medium text-slate-900 dark:text-white">{record.date}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {record.kioskName}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                              record.bagColor === 'green'
                                ? 'text-[#2E7D32] dark:text-emerald-400'
                                : 'text-[#1565C0] dark:text-blue-400'
                            }`}
                          >
                            <span
                              className={`h-2.5 w-2.5 rounded-sm ${
                                record.bagColor === 'green' ? 'bg-[#2E7D32]' : 'bg-[#1565C0]'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{record.bagColor === 'green' ? 'Green' : 'Blue'}</span>
                          </span>
                        </td>
                        <td className="font-mono-num px-4 py-3.5 text-right font-medium text-slate-700 dark:text-slate-300">
                          {record.weightKg.toFixed(1)} kg
                        </td>
                        <td className="font-mono-num px-4 py-3.5 text-right font-bold text-slate-900 dark:text-white">
                          {record.purityPct}%
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${
                              record.band === 'full'
                                ? 'bg-emerald-50 text-[#2E7D32] dark:bg-emerald-950/60 dark:text-emerald-300'
                                : record.band === 'half'
                                ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            }`}
                          >
                            {bandInfo.labelEn}
                          </span>
                        </td>
                        <td className="font-mono-num py-3.5 pl-4 text-right font-bold text-[#2E7D32] dark:text-emerald-400">
                          +₹{record.rewardInr.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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
          onOpenCertificates={() => setCertificatesModalOpen(true)}
          onOpenRewards={() => setRewardsModalOpen(true)}
        />
      )}

      {/* ===================== TAB 2: MY COMPLAINTS & REQUESTS ===================== */}
      {activeTab === 'complaints' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                My Reported Issues & Doorstep Requests ({complaints.length})
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Track real-time progress, worker dispatch, and completion proof for your household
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
                You can submit a missed pickup or dispenser issue anytime.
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
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            item.status === 'resolved'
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
                        className={`h-0.5 flex-1 mx-2 ${
                          item.assignedWorkerId || item.status === 'in_progress' || item.status === 'resolved'
                            ? 'bg-[#2E7D32]'
                            : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      />

                      {/* Step 2: Assigned */}
                      <div
                        className={`flex items-center gap-2 font-bold ${
                          item.assignedWorkerId || item.status === 'in_progress' || item.status === 'resolved'
                            ? 'text-[#2E7D32] dark:text-emerald-400'
                            : 'text-slate-400'
                        }`}
                      >
                        <div
                          className={`flex h-6 w-6 items-center justify-center rounded-full ${
                            item.assignedWorkerId || item.status === 'in_progress' || item.status === 'resolved'
                              ? 'bg-[#2E7D32] text-white'
                              : 'bg-slate-200 text-slate-600 dark:bg-slate-800'
                          }`}
                        >
                          <Truck className="h-3.5 w-3.5" />
                        </div>
                        <span>Assigned to Staff</span>
                      </div>

                      <div
                        className={`h-0.5 flex-1 mx-2 ${
                          item.status === 'resolved' ? 'bg-[#2E7D32]' : 'bg-slate-200 dark:bg-slate-700'
                        }`}
                      />

                      {/* Step 3: Resolved */}
                      <div
                        className={`flex items-center gap-2 font-bold ${
                          item.status === 'resolved'
                            ? 'text-[#2E7D32] dark:text-emerald-400'
                            : 'text-slate-400'
                        }`}
                      >
                        <div
                          className={`flex h-6 w-6 items-center justify-center rounded-full ${
                            item.status === 'resolved'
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
                onClick={() => store.markNotificationAsRead(n.id)}
                className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                  n.read
                    ? 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                    : 'border-emerald-200 bg-emerald-50/50 text-slate-900 dark:border-emerald-900/60 dark:bg-emerald-950/20 dark:text-white font-semibold'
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
                onClick={() => {
                  const updatedVal = !profile.privacyHideFlat;
                  store.updateResidentProfile(residentId, { privacyHideFlat: updatedVal });
                  showToast(updatedVal ? 'Flat number hidden on leaderboard' : 'Flat number visible on leaderboard');
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shrink-0 ${
                  profile.privacyHideFlat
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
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
                  <option value="Missed Doorstep Pickup">Missed Doorstep Pickup</option>
                  <option value="Kiosk Machine Offline / Full">Kiosk Machine Offline / Full</option>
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
                  placeholder="e.g. Morning 8:30 AM collection was missed"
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
                  className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
                >
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== EDIT PROFILE MODAL ===================== */}
      {editProfileModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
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
                  className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================== UPI WITHDRAW MODAL ===================== */}
      {upiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t.upiModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setUpiModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {upiSuccessMsg ? (
              <div className="mt-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-[#2E7D32] dark:bg-emerald-950 dark:text-emerald-400">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h4 className="mt-3 font-display text-base font-bold text-slate-900 dark:text-white">
                  {t.upiSuccessTitle}
                </h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{upiSuccessMsg}</p>
                <button
                  type="button"
                  onClick={() => setUpiModalOpen(false)}
                  className="mt-5 w-full rounded-xl bg-[#2E7D32] py-2 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  {t.upiClose}
                </button>
              </div>
            ) : (
              <form onSubmit={handleWithdraw} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    {t.upiIdLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@okaxis"
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span>{t.upiAmountLabel}</span>
                    <span className="text-slate-500">Max: ₹{walletBalance.toFixed(2)}</span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    max={walletBalance}
                    required
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setUpiModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
                  >
                    {t.upiSendBtn}
                  </button>
                </div>
              </form>
            )}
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
