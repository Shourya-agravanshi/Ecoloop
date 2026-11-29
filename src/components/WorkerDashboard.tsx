import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Clock,
  FileCheck,
  FileText,
  Flame,
  Image,
  IndianRupee,
  MapPin,
  MessageSquare,
  Package,
  PackageCheck,
  Phone,
  Plus,
  Scale,
  Shield,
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
import type {
  Complaint,
  ComplaintStatus,
  Language,
  PickupStatus,
  PickupTask,
  PointsRuleConfig,
  RecyclingActivityType,
  RecyclingVerificationRecord,
  ResidentProfile,
  WorkerProfile,
  WorkerRoleType,
} from '../types';
import { RecyclingVerificationModal } from './RecyclingVerificationModal';

interface WorkerDashboardProps {
  language: Language;
  darkMode: boolean;
  activeSubTab?: 'tasks' | 'pickups' | 'verify' | 'earnings' | 'profile';
  onSubTabChange?: (tab: 'tasks' | 'pickups' | 'verify' | 'earnings' | 'profile') => void;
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

  const [internalTab, setInternalTab] = useState<'tasks' | 'pickups' | 'verify' | 'earnings' | 'profile'>('tasks');
  const activeTab = externalSubTab || internalTab;

  const setActiveTab = (tab: 'tasks' | 'pickups' | 'verify' | 'earnings' | 'profile') => {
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
  const [pickups, setPickups] = useState<PickupTask[]>(store.getPickups());
  const [weeklyCommission, setWeeklyCommission] = useState<number>(2140);
  const [taskFilter, setTaskFilter] = useState<'all' | 'pending' | 'in_progress' | 'resolved'>('all');

  // Gamification & Verifications State
  const [verificationModalOpen, setVerificationModalOpen] = useState(false);
  const [residents, setResidents] = useState<ResidentProfile[]>(store.getResidents());
  const [verifications, setVerifications] = useState<RecyclingVerificationRecord[]>(
    store.getVerifications()
  );
  const [pointsConfig, setPointsConfig] = useState<PointsRuleConfig[]>(store.getPointsConfig());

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
    const unsubscribe = store.subscribe(() => {
      setWorkerProfile(store.getWorkerById(workerId) || store.getWorkers()[0]);
      setAssignedComplaints(store.getComplaintsForWorker(workerId));
      setPickups(store.getPickups());
      setResidents(store.getResidents());
      setVerifications(store.getVerifications());
      setPointsConfig(store.getPointsConfig());
    });
    return unsubscribe;
  }, [workerId]);

  const handleVerifyContribution = (data: {
    residentId: string;
    workerId: string;
    workerName: string;
    role: 'worker' | 'admin';
    activity: RecyclingActivityType;
    weightKg?: number;
    notes?: string;
  }) => {
    const res = store.verifyContribution(data);
    if (res.success) {
      showToast(`🌟 Successfully credited +${res.pointsAwarded} points to resident!`);
      setVerifications(store.getVerifications());
    }
    return res;
  };

  const handleAdvancePickup = (taskId: string) => {
    const task = pickups.find((p) => p.id === taskId);
    if (!task) return;

    if (task.status === 'pending') {
      store.updatePickupStatus(taskId, 'collected');
      showToast(language === 'hi' ? 'बैग एकत्रित किए गए' : 'Doorstep bags collected');
    } else if (task.status === 'collected') {
      store.updatePickupStatus(taskId, 'deposited');
      setWeeklyCommission((c) => Number((c + task.commissionInr).toFixed(2)));
      showToast(
        language === 'hi'
          ? `कियोस्क में जमा! +₹${task.commissionInr.toFixed(0)} कमीशन क्रेडिट हुआ`
          : `Deposited at kiosk! +₹${task.commissionInr.toFixed(0)} instant commission credited`
      );
    }
  };

  const handleOpenTaskUpdate = (task: Complaint) => {
    setSelectedTask(task);
    setNewStatus(task.status);
    setWorkerNote(task.workerNotes || '');
    setProofPhotoData(task.completionProofPhoto || null);
  };

  const handleSaveTaskUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;

    store.updateComplaintStatus(
      selectedTask.id,
      newStatus,
      workerNote.trim() || undefined,
      proofPhotoData || undefined,
      'worker',
      workerProfile?.name || 'Ramesh Kumar (Field Worker)'
    );

    showToast(
      language === 'hi'
        ? `कार्य स्थिति अपडेट की गई: ${newStatus.replace('_', ' ')}`
        : `Task ${selectedTask.id} updated to ${newStatus.replace('_', ' ')}`
    );

    setSelectedTask(null);
  };

  // Image Upload Simulation / Handling
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setProofPhotoData(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleUsePresetProof = () => {
    // Generate an illustrative completion proof SVG badge
    const svgProof = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240"><rect width="400" height="240" fill="%232e7d32"/><circle cx="200" cy="90" r="40" fill="%234caf50"/><path d="M185 90l10 10 20-20" stroke="white" stroke-width="6" fill="none" stroke-linecap="round"/><text x="200" y="160" font-family="sans-serif" font-size="16" fill="white" text-anchor="middle" font-weight="bold">Service Verified OK</text><text x="200" y="190" font-family="sans-serif" font-size="12" fill="%23c8e6c9" text-anchor="middle">Field Partner: ${workerProfile?.name || 'Ramesh Kumar'} · ${new Date().toLocaleDateString()}</text></svg>`;
    setProofPhotoData(svgProof);
  };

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

        {/* Rating and Commission Quick Pill */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
            <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
            <span>Rating: {workerProfile?.rating.toFixed(1)} / 5.0</span>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
            <IndianRupee className="h-4 w-4 text-[#2E7D32]" />
            <span>Week Payout: ₹{weeklyCommission}</span>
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
          className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-all hover:border-[#2E7D32] hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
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
          className="cursor-pointer rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs transition-all hover:border-amber-500 hover:shadow-md dark:border-amber-900/40 dark:bg-amber-950/20"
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
          className="cursor-pointer rounded-2xl border border-blue-200 bg-blue-50/50 p-4 shadow-2xs transition-all hover:border-blue-500 hover:shadow-md dark:border-blue-900/40 dark:bg-blue-950/20"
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
          className="cursor-pointer rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs transition-all hover:border-emerald-500 hover:shadow-md dark:border-emerald-900/40 dark:bg-emerald-950/20"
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
            onClick={() => setActiveTab('pickups')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'pickups'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Truck className="h-4 w-4" />
            <span>Doorstep Pickups ({pickups.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('verify')}
            className={`flex items-center gap-2 border-b-2 pb-3 transition-colors whitespace-nowrap ${
              activeTab === 'verify'
                ? 'border-[#2E7D32] text-[#2E7D32] dark:border-emerald-400 dark:text-emerald-400'
                : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Scale className="h-4 w-4" />
            <span>Verify Recycling & Points ({verifications.length})</span>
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

            {/* Status Filter */}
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
                        {task.residentName}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500">Location:</span>{' '}
                      <span className="text-slate-700 dark:text-slate-300">{task.residentAddress}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-500">Contact:</span>{' '}
                      <span className="text-slate-700 dark:text-slate-300">{task.residentPhone}</span>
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

      {/* ===================== TAB 2: DOORSTEP PICKUPS ===================== */}
      {activeTab === 'pickups' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                {t.todaysPickupsTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t.todaysPickupsSub}
              </p>
            </div>
            <span className="text-xs font-bold text-[#2E7D32] dark:text-emerald-400">
              {pickups.filter((p) => p.status === 'deposited').length} of {pickups.length} completed
            </span>
          </div>

          <div className="space-y-3">
            {pickups.map((task) => (
              <div
                key={task.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition-colors hover:bg-slate-100/70 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800/70"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                      {task.id}
                    </span>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {task.household}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      ({task.timeSlot})
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {task.address} · {task.ward}
                  </p>
                  <div className="mt-1.5 flex items-center gap-3 text-xs font-semibold">
                    <span className="text-[#2E7D32] dark:text-emerald-400">
                      {task.greenBags} Green
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-[#1565C0] dark:text-blue-400">
                      {task.blueBags} Blue
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {task.estWeightKg} kg · +₹{task.commissionInr}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setVerificationModalOpen(true)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    <Scale className="h-3.5 w-3.5" />
                    <span>Verify Points</span>
                  </button>

                  {task.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => handleAdvancePickup(task.id)}
                      className="min-h-[40px] rounded-xl bg-[#1565C0] px-4 py-2 text-xs font-bold text-white hover:bg-[#104f99]"
                    >
                      {t.markCollected}
                    </button>
                  )}
                  {task.status === 'collected' && (
                    <button
                      type="button"
                      onClick={() => handleAdvancePickup(task.id)}
                      className="min-h-[40px] rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white hover:bg-[#246327]"
                    >
                      {t.markDeposited}
                    </button>
                  )}
                  {task.status === 'deposited' && (
                    <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-[#2E7D32] dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>+₹{task.commissionInr.toFixed(0)} Credited</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ===================== TAB: VERIFY RECYCLING & POINTS ===================== */}
      {activeTab === 'verify' && (
        <div className="space-y-6">
          {/* Action Hero Header */}
          <div className="rounded-3xl border border-slate-200 bg-gradient-to-r from-emerald-800 via-teal-800 to-slate-900 p-6 text-white shadow-lg sm:p-8">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="space-y-2 max-w-xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-emerald-200">
                  <Scale className="h-3.5 w-3.5 text-amber-300" />
                  <span>Doorstep & MRF Material Verification</span>
                </div>
                <h2 className="text-2xl font-extrabold tracking-tight">
                  Verify Resident Recycling & Award Points
                </h2>
                <p className="text-xs text-emerald-100/90 leading-relaxed sm:text-sm">
                  Weigh plastic, paper, glass, and metal collected from society households. Points are
                  instantly credited to resident profiles and reflect live on the community leaderboard.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setVerificationModalOpen(true)}
                className="flex items-center justify-center gap-2 rounded-2xl bg-amber-500 px-6 py-3.5 text-xs font-extrabold text-white shadow-xl transition hover:bg-amber-600 shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>Verify New Contribution</span>
              </button>
            </div>

            {/* Quick Metrics */}
            <div className="mt-8 grid grid-cols-1 gap-4 border-t border-emerald-700/50 pt-6 sm:grid-cols-3">
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                  Verifications Logged
                </span>
                <span className="text-2xl font-extrabold font-mono text-white mt-1 block">
                  {verifications.length} Contributions
                </span>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                  Total Recycled Waste Weighed
                </span>
                <span className="text-2xl font-extrabold font-mono text-white mt-1 block">
                  {verifications.reduce((sum, v) => sum + (v.weightKg || 0), 0).toFixed(1)} kg
                </span>
              </div>
              <div className="rounded-2xl bg-white/10 p-4 backdrop-blur-sm">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                  Points Credited to Residents
                </span>
                <span className="text-2xl font-extrabold font-mono text-amber-300 mt-1 block">
                  ★ {verifications.reduce((sum, v) => sum + (v.pointsAwarded || 0), 0)} pts
                </span>
              </div>
            </div>
          </div>

          {/* Verification Audit Table */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileCheck className="h-5 w-5 text-emerald-600" />
                  Recent Recycling Verification Audit Log
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Certified entries with weight measurements, activity type, and awarded points
                </p>
              </div>

              <button
                type="button"
                onClick={() => setVerificationModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Verification</span>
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
                    <th className="py-3 px-4">Verified By</th>
                    <th className="py-3 px-4">Date & Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-xs">
                  {verifications.map((record) => (
                    <tr key={record.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900 dark:text-white">
                          {record.residentName}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {record.flatNumber} · {record.society}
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
                        {record.verifiedByWorkerName}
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

      {/* ===================== TAB 3: EARNINGS & STATS ===================== */}
      {activeTab === 'earnings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Commission Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Weekly Collection Payout
                </span>
                <IndianRupee className="h-5 w-5 text-[#2E7D32]" />
              </div>
              <div className="mt-3 font-mono-num text-3xl font-extrabold text-slate-900 dark:text-white">
                ₹{weeklyCommission.toFixed(2)}
              </div>
              <p className="mt-1 text-xs text-[#2E7D32] dark:text-emerald-400 font-semibold">
                Credited directly to linked Aadhaar bank account
              </p>
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Dry Segregated (Blue):</span>
                  <span className="font-bold text-slate-900 dark:text-white">₹3.50 / kg</span>
                </div>
                <div className="flex justify-between">
                  <span>Wet Compostable (Green):</span>
                  <span className="font-bold text-slate-900 dark:text-white">₹1.50 / kg</span>
                </div>
              </div>
            </div>

            {/* Monthly Stipend Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">
                  Monthly Kiosk Stipend
                </span>
                <BadgeCheck className="h-5 w-5 text-[#1565C0]" />
              </div>
              <div className="mt-3 font-mono-num text-3xl font-extrabold text-slate-900 dark:text-white">
                ₹6,500.00
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Fixed monthly grant for kiosk maintenance & dispenser support
              </p>
              <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                Next disbursement date: <span className="font-bold text-slate-900 dark:text-white">01 Dec 2026</span>
              </div>
            </div>

            {/* Total Bags Checked */}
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
                Doorstep pickups and community issue tickets closed
              </p>
              <div className="mt-4 border-t border-slate-100 pt-3 text-xs font-semibold text-[#2E7D32] dark:border-slate-800 dark:text-emerald-400">
                Quality Rating: 4.9 / 5.0 (Zone Rank #1)
              </div>
            </div>
          </div>

          {/* Weekly Collection Chart */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-5">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t.workerChartTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daily volume and earnings credited over the current cycle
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
                    name="Weight (kg)"
                    fill="#2E7D32"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    yAxisId="right"
                    dataKey="earningsInr"
                    name="Earnings (₹)"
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
                  <p className="font-bold text-slate-900 dark:text-white">{workerProfile?.phone}</p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Official Email:</span>
                  <p className="font-bold text-slate-900 dark:text-white">{workerProfile?.email}</p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Partner Since:</span>
                  <p className="font-bold text-slate-900 dark:text-white">{workerProfile?.registeredDate}</p>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Operational Status:</span>
                  <p className="font-bold text-[#2E7D32] dark:text-emerald-400">Verified & Active</p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ===================== UPDATE TASK STATUS MODAL ===================== */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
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

      {/* Recycling Verification & Points Modal */}
      <RecyclingVerificationModal
        isOpen={verificationModalOpen}
        onClose={() => setVerificationModalOpen(false)}
        residents={residents}
        pointsConfig={pointsConfig}
        workerId={workerId}
        workerName={workerProfile?.name || 'Worker'}
        userRole="worker"
        onVerify={handleVerifyContribution}
      />
    </div>
  );
};
