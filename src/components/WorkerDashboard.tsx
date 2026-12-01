import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileCheck,
  FileText,
  Flame,
  Image,
  IndianRupee,
  Layers,
  MapPin,
  MessageSquare,
  Package,
  PackageCheck,
  Phone,
  Plus,
  Scale,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Truck,
  Upload,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WORKER_WEEKLY_STATS } from '../data/mockData';
import { TRANSLATIONS } from '../i18n';
import { authService } from '../services/auth';
import { store } from '../services/store';
import { uploadEcoLoopImage } from '../lib/firebaseStorageUpload';
import { maskAddress, maskEmail, maskPhone } from '../utils/privacy';
import type {
  Complaint,
  ComplaintStatus,
  KioskRecord,
  Language,
  PointsRuleConfig,
  RecyclingBagRecord,
  RecyclingRewardConfig,
  ResidentProfile,
  WasteMaterialCategory,
  WorkerProfile,
  WorkerRoleType,
} from '../types';
import {
  calculateBagPurity,
  classifyPurity,
  WASTE_CATEGORIES,
  WASTE_CATEGORY_LABELS,
} from '../utils/recyclingPerformance';

interface WorkerDashboardProps {
  language: Language;
  darkMode: boolean;
  activeSubTab?: 'tasks' | 'bags' | 'kiosks' | 'earnings' | 'profile';
  onSubTabChange?: (tab: 'tasks' | 'bags' | 'kiosks' | 'earnings' | 'profile') => void;
}

export const WorkerDashboard: React.FC<WorkerDashboardProps> = ({
  language,
  darkMode,
  activeSubTab: externalSubTab,
  onSubTabChange,
}) => {
  const t = TRANSLATIONS[language];
  const currentUser = authService.getCurrentUser();
  const workerId = currentUser?.id || 'EL-W-108';

  const [internalTab, setInternalTab] = useState<'tasks' | 'bags' | 'kiosks' | 'earnings' | 'profile'>('tasks');
  const validTabs = ['tasks', 'bags', 'kiosks', 'earnings', 'profile'] as const;
  const activeTab =
    externalSubTab && (validTabs as readonly string[]).includes(externalSubTab)
      ? externalSubTab
      : internalTab;

  const setActiveTab = (tab: 'tasks' | 'bags' | 'kiosks' | 'earnings' | 'profile') => {
    setInternalTab(tab);
    if (onSubTabChange) onSubTabChange(tab);
  };

  // State from store
  const [workerProfile, setWorkerProfile] = useState<WorkerProfile | undefined>(
    store.getWorkerById(workerId) || store.getWorkers()[0]
  );
  const [assignedComplaints, setAssignedComplaints] = useState<Complaint[]>(
    store.getComplaintsForWorker(workerId)
  );
  const [kiosks, setKiosks] = useState<KioskRecord[]>(store.getKiosks());
  const [recyclingBags, setRecyclingBags] = useState<RecyclingBagRecord[]>(() => store.getRecyclingBags());
  const [rewardConfig, setRewardConfig] = useState<RecyclingRewardConfig>(() => store.getRewardConfig());
  const [bagQueueFilter, setBagQueueFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [monthlyStipend, setMonthlyStipend] = useState<number>(workerProfile?.monthlyStipend || 6500);
  const [taskFilter, setTaskFilter] = useState<'all' | 'pending' | 'in_progress' | 'resolved'>('all');

  // Privacy Protection Mode (Masks sensitive resident and personal contact details)
  const [privacyMaskEnabled, setPrivacyMaskEnabled] = useState<boolean>(true);

  // Bag Verification Modal state
  const [verifyingBag, setVerifyingBag] = useState<RecyclingBagRecord | null>(null);
  const [verifyCategory, setVerifyCategory] = useState<WasteMaterialCategory>('plastic');
  const [verifyMeasuredKg, setVerifyMeasuredKg] = useState('');
  const [verifyAcceptedKg, setVerifyAcceptedKg] = useState('');
  const [verifyRejectedKg, setVerifyRejectedKg] = useState('');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifyPhoto, setVerifyPhoto] = useState<string | null>(null);
  const [verifyingSubmit, setVerifyingSubmit] = useState(false);

  // Update Status Modal
  const [selectedTask, setSelectedTask] = useState<Complaint | null>(null);
  const [newStatus, setNewStatus] = useState<ComplaintStatus>('in_progress');
  const [workerNote, setWorkerNote] = useState('');
  const [proofPhotoData, setProofPhotoData] = useState<string | null>(null);

  // Toast feedback
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), 3500);
  };

  useEffect(() => {
    const syncLocal = () => {
      const p = store.getWorkerById(workerId) || store.getWorkers()[0];
      setWorkerProfile(p);
      if (p?.monthlyStipend) setMonthlyStipend(p.monthlyStipend);
      setAssignedComplaints(store.getComplaintsForWorker(workerId));
      setKiosks(store.getKiosks());
      setRecyclingBags(store.getRecyclingBags());
      setRewardConfig(store.getRewardConfig());
    };
    syncLocal();
    store.syncWithBackend();
    const unsubscribe = store.subscribe(syncLocal);
    return unsubscribe;
  }, [workerId]);

  const handleRestockKiosk = async (kioskId: string) => {
    await store.updateKioskStatus(kioskId, true, 50);
    setKiosks(store.getKiosks());
    showToast(
      language === 'hi'
        ? 'कियोस्क में 50 बैग रीफिल किए गए'
        : 'Refilled +50 bags into kiosk dispenser'
    );
  };

  const handleEmptyKiosk = async (kioskId: string) => {
    await store.updateKioskStatus(kioskId, true, 0, 0);
    setKiosks(store.getKiosks());
    showToast(
      language === 'hi'
        ? 'कियोस्क बिन खाली किया गया और सर्विस रिकॉर्ड की गई'
        : 'Kiosk compartment cleared and serviced successfully'
    );
  };

  const handleOpenTaskUpdate = (task: Complaint) => {
    setSelectedTask(task);
    setNewStatus(task.status);
    setWorkerNote(task.workerNotes || '');
    setProofPhotoData(task.completionProofPhoto || null);
  };

  const handleSaveTaskUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;

    const res = await store.updateComplaintStatus(
      selectedTask.id,
      newStatus,
      workerNote.trim() || undefined,
      proofPhotoData || undefined,
      'worker',
      workerProfile?.name || 'Ramesh Kumar (Field Worker)'
    );

    if (res.success) {
      showToast(
        language === 'hi'
          ? `कार्य स्थिति अपडेट की गई: ${newStatus.replace('_', ' ')}`
          : `Task ${selectedTask.id} updated to ${newStatus.replace('_', ' ')}`
      );
      setSelectedTask(null);
    } else {
      showToast(`⚠️ ${res.error || 'Failed to update task'}`);
    }
  };

  // Image Upload Simulation / Handling
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const inlineUrl = reader.result as string;
        setProofPhotoData(inlineUrl);
        const uploadedUrl = await uploadEcoLoopImage({
          file,
          dataUrl: inlineUrl,
          folder: 'proofs',
          ownerId: workerId,
        });
        setProofPhotoData(uploadedUrl);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUsePresetProof = () => {
    // Generate an illustrative completion proof SVG badge
    const svgProof = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240"><rect width="400" height="240" fill="%232e7d32"/><circle cx="200" cy="90" r="40" fill="%234caf50"/><path d="M185 90l10 10 20-20" stroke="white" stroke-width="6" fill="none" stroke-linecap="round"/><text x="200" y="160" font-family="sans-serif" font-size="16" fill="white" text-anchor="middle" font-weight="bold">Service Verified OK</text><text x="200" y="190" font-family="sans-serif" font-size="12" fill="%23c8e6c9" text-anchor="middle">Field Partner: ${workerProfile?.name || 'Ramesh Kumar'} · ${new Date().toLocaleDateString()}</text></svg>`;
    setProofPhotoData(svgProof);
  };

  const openBagVerificationModal = (bag: RecyclingBagRecord) => {
    const baseMeasured = bag.measuredWeightKg ?? bag.submittedWeightKg;
    const baseAccepted = bag.acceptedWeightKg ?? baseMeasured;
    const baseRejected = bag.rejectedWeightKg ?? Math.max(0, Number((baseMeasured - baseAccepted).toFixed(2)));
    setVerifyingBag(bag);
    setVerifyCategory(bag.wasteCategory);
    setVerifyMeasuredKg(String(baseMeasured));
    setVerifyAcceptedKg(String(baseAccepted));
    setVerifyRejectedKg(String(baseRejected));
    setVerifyNotes(bag.verificationNotes || '');
    setVerifyPhoto(bag.verificationPhoto || null);
  };

  const handleSubmitBagVerification = async (rejectBag = false) => {
    if (!verifyingBag || verifyingSubmit) return;
    setVerifyingSubmit(true);
    try {
      const measured = Number(verifyMeasuredKg);
      const accepted = Number(verifyAcceptedKg);
      const rejected = Number(verifyRejectedKg);
      const res = await store.verifyRecyclingBag(verifyingBag.id, {
        measuredWeightKg: rejectBag ? 0 : measured,
        acceptedWeightKg: rejectBag ? 0 : accepted,
        rejectedWeightKg: rejectBag ? measured || verifyingBag.submittedWeightKg : rejected,
        wasteCategory: verifyCategory,
        notes: verifyNotes.trim() || undefined,
        verificationPhoto: verifyPhoto || undefined,
        rejectBag,
      });
      if (res.success && res.bag) {
        setVerifyingBag(null);
        showToast(
          rejectBag
            ? `Bag ${res.bag.id} marked Rejected (₹0 reward).`
            : `Bag ${res.bag.id} verified at ${res.bag.purityPct?.toFixed(1)}% purity (${res.bag.purityCategory}).`
        );
      } else {
        showToast(`⚠️ ${res.error || 'Bag verification failed.'}`);
      }
    } finally {
      setVerifyingSubmit(false);
    }
  };

  // Bag queue metrics
  const pendingBagsCount = recyclingBags.filter((b) => b.status === 'pending').length;
  const filteredBagsQueue = recyclingBags.filter((b) =>
    bagQueueFilter === 'all' ? true : b.status === bagQueueFilter
  );

  // Metrics
  const pendingTasksCount = assignedComplaints.filter((c) => c.status === 'pending').length;
  const inProgressTasksCount = assignedComplaints.filter((c) => c.status === 'in_progress').length;
  const completedTasksCount = assignedComplaints.filter((c) => c.status === 'resolved').length;

  const filteredTasks = assignedComplaints.filter((c) => {
    if (taskFilter === 'all') return true;
    return c.status === taskFilter;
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

      {/* Header + Worker Role Banner */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300">
              <Truck className="h-3.5 w-3.5" />
              <span>Field Worker Workspace</span>
            </span>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              ID: {workerProfile?.id || 'EL-W-108'}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {language === 'hi' ? `नमस्ते, ${workerProfile?.name}` : `Namaste, ${workerProfile?.name}`}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {workerProfile?.role} · {workerProfile?.zone}
          </p>
        </div>

        {/* Rating and Monthly Stipend Quick Pill */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
            <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
            <span>Rating: {workerProfile?.rating.toFixed(1)} / 5.0</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
            <IndianRupee className="h-4 w-4 text-[#2E7D32]" />
            <span>Monthly Stipend: ₹{monthlyStipend.toLocaleString('en-IN')}</span>
          </div>
        </div>
      </div>

      {/* 4 Quick Stat Summary Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div
          onClick={() => {
            setTaskFilter('all');
            setActiveTab('tasks');
          }}
          className="eco-card cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs hover:border-[#2E7D32] dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-semibold">Assigned Tasks</span>
            <Package className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-2 font-mono-num text-2xl font-extrabold text-slate-900 dark:text-white">
            {assignedComplaints.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Community requests
          </p>
        </div>

        <div
          onClick={() => {
            setTaskFilter('pending');
            setActiveTab('tasks');
          }}
          className="eco-card cursor-pointer rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs hover:border-amber-500 dark:border-amber-900/40 dark:bg-amber-950/20"
        >
          <div className="flex items-center justify-between text-amber-800 dark:text-amber-300">
            <span className="text-xs font-bold">Pending Action</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-mono-num text-2xl font-extrabold text-amber-900 dark:text-amber-200">
            {pendingTasksCount}
          </div>
          <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
            Awaiting inspection
          </p>
        </div>

        <div
          onClick={() => {
            setTaskFilter('in_progress');
            setActiveTab('tasks');
          }}
          className="eco-card cursor-pointer rounded-2xl border border-blue-200 bg-blue-50/50 p-4 shadow-2xs hover:border-blue-500 dark:border-blue-900/40 dark:bg-blue-950/20"
        >
          <div className="flex items-center justify-between text-blue-800 dark:text-blue-300">
            <span className="text-xs font-bold">In Progress</span>
            <Clock className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-2 font-mono-num text-2xl font-extrabold text-blue-900 dark:text-blue-200">
            {inProgressTasksCount}
          </div>
          <p className="mt-1 text-[11px] text-blue-700 dark:text-blue-400">
            Currently attending
          </p>
        </div>

        <div
          onClick={() => {
            setTaskFilter('resolved');
            setActiveTab('tasks');
          }}
          className="eco-card cursor-pointer rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs hover:border-emerald-500 dark:border-emerald-900/40 dark:bg-emerald-950/20"
        >
          <div className="flex items-center justify-between text-emerald-800 dark:text-emerald-300">
            <span className="text-xs font-bold">Completed Tasks</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-mono-num text-2xl font-extrabold text-emerald-900 dark:text-emerald-200">
            {completedTasksCount}
          </div>
          <p className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-400">
            Verified & closed
          </p>
        </div>
      </div>

      {/* Sub Navigation Tabs */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <nav className="flex space-x-6 overflow-x-auto pb-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('tasks')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'tasks'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Package className="h-4 w-4" />
            <span>Assigned Tasks & Complaints</span>
            {pendingTasksCount > 0 && (
              <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                {pendingTasksCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('bags')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'bags'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Scale className="h-4 w-4" />
            <span>Bag Verification Queue</span>
            {pendingBagsCount > 0 && (
              <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                {pendingBagsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('kiosks')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'kiosks'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>Kiosk Stations & Servicing ({kiosks.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('earnings')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'earnings'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <IndianRupee className="h-4 w-4" />
            <span>Earnings & Stats</span>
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
            <span>Worker Profile</span>
          </button>
        </nav>
      </div>

      {/* ===================== TAB 1: ASSIGNED TASKS & COMPLAINTS ===================== */}
      {activeTab === 'tasks' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                Assigned Community Requests ({assignedComplaints.length})
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Tasks assigned directly to you by the municipal admin. Update status and attach completion proof.
              </p>
            </div>

            {/* Status Filter & Privacy Toggle */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPrivacyMaskEnabled(!privacyMaskEnabled)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  privacyMaskEnabled
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
                title="Toggle privacy protection for resident personal data"
              >
                {privacyMaskEnabled ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Resident Privacy: Protected</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5 text-slate-500" />
                    <span>Resident Privacy: Revealed</span>
                  </>
                )}
              </button>

              <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(['all', 'pending', 'in_progress', 'resolved'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setTaskFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize transition-colors ${
                      taskFilter === st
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

          {filteredTasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center dark:border-slate-800">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                No tasks in this category
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All assigned work for this filter has been attended to.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredTasks.map((task) => (
                <div
                  key={task.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs transition-all hover:border-[#2E7D32]/50 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                          {task.id}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            task.priority === 'urgent'
                              ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
                              : task.priority === 'high'
                              ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300'
                          }`}
                        >
                          {task.priority} Priority
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            task.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : task.status === 'in_progress'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {task.status.replace('_', ' ')}
                        </span>
                      </div>
                      <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                        {task.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        {task.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenTaskUpdate(task)}
                      className="shrink-0 rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
                    >
                      Update Task & Notes
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-3 dark:bg-slate-800/40">
                    <div>
                      <span className="font-semibold text-slate-500">Resident:</span>{' '}
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {privacyMaskEnabled
                          ? `${task.residentName.split(' ')[0]} •••`
                          : task.residentName}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500">Location:</span>{' '}
                      <span className="text-slate-700 dark:text-slate-300">
                        {privacyMaskEnabled
                          ? maskAddress(task.residentAddress, task.ward)
                          : task.residentAddress}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500">Contact:</span>{' '}
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {privacyMaskEnabled
                          ? maskPhone(task.residentPhone)
                          : task.residentPhone}
                      </span>
                    </div>
                  </div>

                  {task.workerNotes && (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-300">
                      <span className="font-bold">Latest Note:</span> {task.workerNotes}
                    </div>
                  )}

                  {task.completionProofPhoto && (
                    <div className="mt-3 flex items-center gap-3">
                      <span className="text-xs font-semibold text-slate-500">Attached Proof:</span>
                      <img
                        src={task.completionProofPhoto}
                        alt="Proof"
                        className="h-12 w-20 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ===================== TAB 1B: BAG VERIFICATION QUEUE ===================== */}
      {activeTab === 'bags' && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                <Scale className="h-5 w-5 text-[#2E7D32] dark:text-emerald-400" />
                <span>Resident Bag Verification Queue ({filteredBagsQueue.length})</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Weigh submitted bags, separate contaminated fraction, and confirm waste category. Purity % and resident rewards are computed automatically by the central server.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800">
              {(['all', 'pending', 'verified', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setBagQueueFilter(st)}
                  className={`rounded-lg px-2.5 py-1 capitalize transition ${
                    bagQueueFilter === st
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {filteredBagsQueue.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No bags in this filter queue.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-3">Bag ID &amp; Resident</th>
                    <th className="px-3 py-2.5">Material &amp; Color</th>
                    <th className="px-3 py-2.5 text-right">Est. Submitted</th>
                    <th className="px-3 py-2.5 text-right">Verified Weights</th>
                    <th className="px-3 py-2.5 text-right">Auto Purity</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="py-2.5 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredBagsQueue.map((bag) => (
                    <tr key={bag.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-3">
                        <p className="font-mono font-bold text-slate-900 dark:text-white">
                          {bag.id}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {bag.residentId} ·{' '}
                          {privacyMaskEnabled
                            ? `${bag.residentName.split(' ')[0]} •••`
                            : bag.residentName}{' '}
                          ({bag.ward})
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {WASTE_CATEGORY_LABELS[bag.wasteCategory]}
                        </span>
                        <span
                          className={`ml-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            bag.bagColor === 'green'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                          }`}
                        >
                          {bag.bagColor}
                        </span>
                        <p className="text-[10px] text-slate-400">{bag.kioskName}</p>
                      </td>
                      <td className="font-mono-num px-3 py-3 text-right text-slate-700 dark:text-slate-300">
                        {bag.submittedWeightKg.toFixed(2)} kg
                      </td>
                      <td className="font-mono-num px-3 py-3 text-right text-slate-700 dark:text-slate-300">
                        {bag.measuredWeightKg !== undefined ? (
                          <span>
                            {bag.measuredWeightKg.toFixed(2)} kg{' '}
                            <span className="block text-[10px] text-slate-400">
                              +{bag.acceptedWeightKg?.toFixed(2)} / -{bag.rejectedWeightKg?.toFixed(2)}
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono-num">
                        {typeof bag.purityPct === 'number' ? (
                          <span className="font-bold text-slate-900 dark:text-white">
                            {bag.purityPct.toFixed(1)}% ({bag.purityCategory})
                          </span>
                        ) : (
                          <div>
                            <span className="text-slate-400">Pending</span>
                            {bag.aiEstimatedPurityPct !== undefined && (
                              <span className="block text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                                AI Est. {bag.aiEstimatedPurityPct.toFixed(1)}%
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${
                            bag.status === 'verified'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : bag.status === 'pending'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {bag.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => openBagVerificationModal(bag)}
                          className="rounded-lg bg-[#2E7D32] px-3 py-1.5 text-[11px] font-bold text-white shadow-xs hover:bg-emerald-800"
                        >
                          {bag.status === 'pending' ? 'Verify & Weigh' : 'Edit Measurements'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ===================== TAB 2: KIOSK STATIONS & SERVICING ===================== */}
      {activeTab === 'kiosks' && (
        <section className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="h-5 w-5 text-[#2E7D32]" />
                  <span>Kiosk Stations & Waste Compartments ({kiosks.length})</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Monitor automated kiosk fill capacity, restock biodegradable/non-biodegradable bag rolls, and log servicing.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {kiosks.filter((k) => k.online).length} of {kiosks.length} Online
                </span>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              {kiosks.map((kiosk) => {
                const isFull = kiosk.binFillPct >= 85;
                const isLowBagStock = kiosk.greenBagStock < 40 || kiosk.blueBagStock < 40;

                return (
                  <div
                    key={kiosk.id}
                    className={`rounded-2xl border p-5 shadow-2xs transition-all flex flex-col justify-between ${
                      isLowBagStock
                        ? 'border-amber-400 bg-amber-50/30 dark:border-amber-700/80 dark:bg-amber-950/20'
                        : 'border-slate-200 bg-white hover:border-[#2E7D32]/40 dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                              {kiosk.id}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                kiosk.online
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                              }`}
                            >
                              {kiosk.online ? 'Online' : 'Offline'}
                            </span>
                            {isLowBagStock && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800 flex items-center gap-1">
                                <AlertTriangle className="h-3 w-3 text-amber-600" />
                                <span>Refill Bags Needed</span>
                              </span>
                            )}
                            {isFull && (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                                Bin Full
                              </span>
                            )}
                          </div>
                          <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white">
                            {kiosk.location}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            <span>{kiosk.ward}</span>
                          </p>
                        </div>
                      </div>

                      {/* Fill Level Meter */}
                      <div className="mt-4 space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="font-semibold text-slate-600 dark:text-slate-400">Waste Bin Fill Level:</span>
                          <span className={`font-mono font-bold ${isFull ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                            {kiosk.binFillPct}% Full
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full transition-all ${
                              isFull
                                ? 'bg-rose-500'
                                : kiosk.binFillPct > 60
                                ? 'bg-amber-500'
                                : 'bg-[#2E7D32]'
                            }`}
                            style={{ width: `${kiosk.binFillPct}%` }}
                          />
                        </div>
                      </div>

                      {/* Bag Stock Counters */}
                      <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                        <div className={`rounded-xl p-3 border ${
                          kiosk.greenBagStock < 40
                            ? 'bg-amber-50/80 border-amber-300 dark:bg-amber-950/30 dark:border-amber-800'
                            : 'bg-emerald-50/70 border-emerald-100 dark:bg-emerald-950/20 dark:border-emerald-900/40'
                        }`}>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                              Green Bags (Wet)
                            </span>
                            {kiosk.greenBagStock < 40 && (
                              <span className="text-[9px] font-extrabold text-rose-600 uppercase">Low</span>
                            )}
                          </div>
                          <span className="font-mono text-base font-extrabold text-emerald-900 dark:text-emerald-200 mt-0.5 block">
                            {kiosk.greenBagStock} rolls
                          </span>
                        </div>
                        <div className={`rounded-xl p-3 border ${
                          kiosk.blueBagStock < 40
                            ? 'bg-amber-50/80 border-amber-300 dark:bg-amber-950/30 dark:border-amber-800'
                            : 'bg-blue-50/70 border-blue-100 dark:bg-blue-950/20 dark:border-blue-900/40'
                        }`}>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                              Blue Bags (Dry)
                            </span>
                            {kiosk.blueBagStock < 40 && (
                              <span className="text-[9px] font-extrabold text-rose-600 uppercase">Low</span>
                            )}
                          </div>
                          <span className="font-mono text-base font-extrabold text-blue-900 dark:text-blue-200 mt-0.5 block">
                            {kiosk.blueBagStock} rolls
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 text-[11px] text-slate-400">
                        Last Serviced: {kiosk.lastSync}
                      </div>
                    </div>

                    {/* Worker Action Buttons */}
                    <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRestockKiosk(kiosk.id)}
                        className={`flex-1 rounded-xl px-3 py-2 text-xs font-bold text-white shadow-xs transition ${
                          isLowBagStock
                            ? 'bg-amber-600 hover:bg-amber-700 animate-pulse-subtle'
                            : 'bg-[#2E7D32] hover:bg-emerald-800'
                        }`}
                      >
                        {isLowBagStock ? '🚨 Urgent Refill (+50)' : '+ Restock Bags (+50)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEmptyKiosk(kiosk.id)}
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition"
                      >
                        Empty Bin (Clear)
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ===================== TAB 3: EARNINGS & STATS ===================== */}
      {activeTab === 'earnings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Monthly Kiosk Stipend Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Monthly Kiosk Honorarium
                </span>
                <IndianRupee className="h-5 w-5 text-[#2E7D32]" />
              </div>
              <div className="mt-3 font-mono-num text-3xl font-extrabold text-slate-900 dark:text-white">
                ₹{monthlyStipend.toFixed(2)}
              </div>
              <p className="mt-1 text-xs text-[#2E7D32] dark:text-emerald-400 font-semibold">
                Guaranteed monthly grant · Kiosk-only pilot model
              </p>
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Kiosk Servicing & Bin Clearance:</span>
                  <span className="font-bold text-slate-900 dark:text-white">₹4,000.00</span>
                </div>
                <div className="flex justify-between">
                  <span>Bag Restocking & Hygiene:</span>
                  <span className="font-bold text-slate-900 dark:text-white">₹2,500.00</span>
                </div>
              </div>
            </div>

            {/* DBT Disbursement Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Aadhaar DBT Disbursement
                </span>
                <BadgeCheck className="h-5 w-5 text-[#1565C0]" />
              </div>
              <div className="mt-3 font-mono-num text-3xl font-extrabold text-slate-900 dark:text-white">
                Verified
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Direct benefit transfer to linked Aadhaar bank account
              </p>
              <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Next Disbursement:</span>
                  <span className="font-bold text-slate-900 dark:text-white">01 Dec 2026</span>
                </div>
                <div className="flex justify-between">
                  <span>Disbursement Cycle:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">Monthly Direct Deposit</span>
                </div>
              </div>
            </div>

            {/* Total Tasks Completed */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Total Tasks Completed
                </span>
                <PackageCheck className="h-5 w-5 text-amber-600" />
              </div>
              <div className="mt-3 font-mono-num text-3xl font-extrabold text-slate-900 dark:text-white">
                {workerProfile?.completedTasksCount || 148}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Kiosk maintenance rounds, bag dispenser refills & bin clearances
              </p>
              <div className="mt-4 border-t border-slate-100 pt-3 text-xs font-semibold text-[#2E7D32] dark:border-slate-800 dark:text-emerald-400">
                Quality Rating: 4.9 / 5.0 (Zone Rank #1)
              </div>
            </div>
          </div>

          {/* Weekly Kiosk Clearance & Service Chart */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-5">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Weekly Kiosk Operations & Clearance Activity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily volume cleared from society kiosks and maintenance rounds completed
              </p>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={WORKER_WEEKLY_STATS}
                  margin={{ top: 10, right: 8, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: axisTickColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: axisTickColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    tick={{ fill: axisTickColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                      borderColor: darkMode ? '#1e293b' : '#e2e8f0',
                      borderRadius: '12px',
                      color: darkMode ? '#f8fafc' : '#0f172a',
                      fontSize: '13px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    yAxisId="left"
                    dataKey="kgCollected"
                    name="Kiosk Waste Cleared (kg)"
                    fill="#2E7D32"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="serviceRounds"
                    name="Service Visits"
                    fill="#1565C0"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* ===================== TAB 4: WORKER PROFILE ===================== */}
      {activeTab === 'profile' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="max-w-2xl">
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Field Partner Identification & Badging
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Official municipal badge issued under the BBMP circular economy initiative
            </p>

            {/* ID Badge Card */}
            <div className="mt-6 overflow-hidden rounded-2xl border border-emerald-300 bg-linear-to-br from-emerald-50 to-green-100/50 p-6 shadow-sm dark:border-emerald-900 dark:from-slate-900 dark:to-emerald-950/40">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[#2E7D32] text-white shadow-md">
                  <UserCheck className="h-10 w-10" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[#2E7D32] px-2.5 py-0.5 text-xs font-bold text-white uppercase tracking-wider">
                      {workerProfile?.role}
                    </span>
                    <span className="font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      {workerProfile?.id}
                    </span>
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {workerProfile?.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {workerProfile?.zone}
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4 border-t border-emerald-200/80 pt-4 text-xs dark:border-emerald-900/60">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Registered Phone:</span>
                  <p className="font-mono font-bold text-slate-900 dark:text-white">
                    {privacyMaskEnabled ? maskPhone(workerProfile?.phone) : workerProfile?.phone}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Official Email:</span>
                  <p className="font-mono font-bold text-slate-900 dark:text-white">
                    {privacyMaskEnabled ? maskEmail(workerProfile?.email) : workerProfile?.email}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Partner Since:</span>
                  <p className="font-bold text-slate-900 dark:text-white">{workerProfile?.registeredDate}</p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Operational Status:</span>
                  <p className="font-bold text-[#2E7D32] dark:text-emerald-400">Verified &amp; Active</p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===================== UPDATE TASK STATUS MODAL ===================== */}
      {selectedTask && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="eco-modal-panel w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Update Task Status & Progress
                </h3>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {selectedTask.id} · {selectedTask.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTaskUpdate} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Set Task Status
                </label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as ComplaintStatus)}
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="pending">Pending</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved / Completed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Work Progress Update / Notes
                </label>
                <textarea
                  rows={3}
                  value={workerNote}
                  onChange={(e) => setWorkerNote(e.target.value)}
                  placeholder="e.g. Arrived on site, collected 2 bags from outside Flat 402, verified segregation..."
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2E7D32] focus:outline-hidden dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              {/* Completion Proof Upload */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Upload Completion Proof / Photo
                </label>
                <div className="mt-1.5 flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <Camera className="h-4 w-4" />
                      <span>Choose Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handlePhotoUpload}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleUsePresetProof}
                      className="rounded-xl border border-[#2E7D32]/30 bg-[#2E7D32]/10 px-3 py-2 text-xs font-bold text-[#2E7D32] hover:bg-[#2E7D32]/20 dark:text-emerald-400"
                    >
                      Use Verified Work Stamp
                    </button>
                  </div>

                  {proofPhotoData && (
                    <div className="relative mt-2 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                      <img
                        src={proofPhotoData}
                        alt="Proof Preview"
                        className="h-32 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setProofPhotoData(null)}
                        className="absolute right-2 top-2 rounded-md bg-slate-900/80 p-1 text-white hover:bg-slate-900"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTask(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800"
                >
                  Save & Notify Resident
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Verify & Weigh Bag Modal */}
      {verifyingBag && (() => {
        const mNum = Number(verifyMeasuredKg) || 0;
        const aNum = Number(verifyAcceptedKg) || 0;
        const previewPurity = mNum > 0 ? calculateBagPurity(aNum, mNum) : 0;
        const previewCat = classifyPurity(previewPurity, rewardConfig);
        const meetsClean = previewPurity >= rewardConfig.cleanThresholdPct;

        return (
          <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
            <div className="eco-modal-panel w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Verify Bag {verifyingBag.id}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {verifyingBag.residentId} · Submitted Est: {verifyingBag.submittedWeightKg.toFixed(2)} kg · {verifyingBag.kioskName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyingBag(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Verified Waste Material Category
                  </label>
                  <select
                    value={verifyCategory}
                    onChange={(e) => setVerifyCategory(e.target.value as WasteMaterialCategory)}
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {WASTE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {WASTE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Total Bag Weight (kg)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.05"
                      value={verifyMeasuredKg}
                      onChange={(e) => {
                        const val = e.target.value;
                        setVerifyMeasuredKg(val);
                        const m = Number(val);
                        const a = Number(verifyAcceptedKg);
                        if (Number.isFinite(m) && Number.isFinite(a)) {
                          setVerifyRejectedKg(String(Math.max(0, Number((m - a).toFixed(2)))));
                        }
                      }}
                      className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Accepted Weight (kg)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      value={verifyAcceptedKg}
                      onChange={(e) => {
                        const val = e.target.value;
                        setVerifyAcceptedKg(val);
                        const m = Number(verifyMeasuredKg);
                        const a = Number(val);
                        if (Number.isFinite(m) && Number.isFinite(a)) {
                          setVerifyRejectedKg(String(Math.max(0, Number((m - a).toFixed(2)))));
                        }
                      }}
                      className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Contaminated (kg)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      value={verifyRejectedKg}
                      onChange={(e) => setVerifyRejectedKg(e.target.value)}
                      className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-mono text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                {/* Read-Only Auto-Calculated Purity Preview */}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      Auto-Calculated Purity Preview (Read-Only)
                    </span>
                    <span className="font-mono-num text-base font-extrabold text-[#2E7D32] dark:text-emerald-400">
                      {previewPurity.toFixed(1)}% · {previewCat}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Clean threshold: ≥{rewardConfig.cleanThresholdPct}% ({meetsClean ? 'Counts as Clean Bag' : 'Non-Clean Bag'}). Rewards &amp; wallet updates are locked and calculated exclusively by the server.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Verification Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={verifyNotes}
                    onChange={(e) => setVerifyNotes(e.target.value)}
                    placeholder="e.g. Clean sorted PET bottles verified on scale"
                    className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Scale / Verification Photo (Optional)
                  </label>
                  <label className="mt-1 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <Camera className="h-4 w-4" />
                    <span>{verifyPhoto ? 'Change Photo' : 'Attach Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          const r = new FileReader();
                          r.onloadend = async () => {
                            const inlineUrl = r.result as string;
                            setVerifyPhoto(inlineUrl);
                            const uploadedUrl = await uploadEcoLoopImage({
                              file: f,
                              dataUrl: inlineUrl,
                              folder: 'proofs',
                              ownerId: verifyingBag?.residentId || workerId,
                            });
                            setVerifyPhoto(uploadedUrl);
                          };
                          r.readAsDataURL(f);
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={verifyingSubmit}
                    onClick={() => handleSubmitBagVerification(true)}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
                  >
                    Reject Bag (₹0)
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setVerifyingBag(null)}
                      className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={verifyingSubmit}
                      onClick={() => handleSubmitBagVerification(false)}
                      className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {verifyingSubmit ? 'Verifying…' : 'Confirm Verified Weights'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
};
