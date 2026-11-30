import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  IndianRupee,
  Leaf,
  Package,
  Plus,
  Scale,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  BagSubmissionStatus,
  PurityCategory,
  RecyclingBagRecord,
  RecyclingRewardConfig,
  ResidentPerformanceMetrics,
} from '../types';
import {
  estimatePendingBagReward,
  getBagColorRatePerKg,
  getPurityQualityFactor,
  STREAK_MILESTONES,
  WASTE_CATEGORIES,
  WASTE_CATEGORY_LABELS,
} from '../utils/recyclingPerformance';
import { InfoPopover } from './common/InteractiveUI';

interface MyRecyclingPerformanceProps {
  perf: ResidentPerformanceMetrics;
  bags: RecyclingBagRecord[];
  config: RecyclingRewardConfig;
  reservedBalance?: number;
  darkMode: boolean;
  onOpenSubmitBag: () => void;
}

const PURITY_BADGE_STYLES: Record<PurityCategory, string> = {
  Excellent:
    'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  Good:
    'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  Average:
    'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  Poor:
    'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
};

const CATEGORY_COLORS: Record<string, string> = {
  plastic: 'bg-sky-500',
  paper: 'bg-amber-500',
  cardboard: 'bg-orange-500',
  glass: 'bg-teal-500',
  metal: 'bg-indigo-500',
  other: 'bg-slate-500',
};

export const MyRecyclingPerformance: React.FC<MyRecyclingPerformanceProps> = ({
  perf,
  bags,
  config,
  reservedBalance = 0,
  darkMode,
  onOpenSubmitBag,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | BagSubmissionStatus>('all');
  const [colorFilter, setColorFilter] = useState<'all' | 'green' | 'blue'>('all');

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';
  const axisTickColor = darkMode ? '#94a3b8' : '#64748b';

  const filteredBags = bags.filter((b) => {
    const statusOk = statusFilter === 'all' ? true : b.status === statusFilter;
    const colorOk = colorFilter === 'all' ? true : b.bagColor === colorFilter;
    return statusOk && colorOk;
  });

  // Next milestone calculation
  const nextMilestone =
    STREAK_MILESTONES.find((m) => m > perf.currentCleanStreak) ??
    STREAK_MILESTONES[STREAK_MILESTONES.length - 1];
  const prevMilestone =
    [...STREAK_MILESTONES].reverse().find((m) => m <= perf.currentCleanStreak) ?? 0;
  const milestoneSpan = Math.max(1, nextMilestone - prevMilestone);
  const progressPct =
    perf.currentCleanStreak >= STREAK_MILESTONES[STREAK_MILESTONES.length - 1]
      ? 100
      : Math.min(
          100,
          Math.max(0, Math.round(((perf.currentCleanStreak - prevMilestone) / milestoneSpan) * 100))
        );

  const maxCategoryKg = Math.max(
    1,
    ...WASTE_CATEGORIES.map((cat) => perf.categoryWeightsKg[cat] || 0)
  );

  const purityTrendData = perf.purityTrend;

  const delta = perf.purityDeltaPct;
  const totalEvaluatedClean = perf.totalCleanBags + perf.totalNonCleanBags;

  return (
    <section
      id="my-recycling-performance"
      className="space-y-6 rounded-2xl border-2 border-emerald-500/20 bg-white p-6 shadow-sm dark:border-emerald-500/20 dark:bg-slate-900"
    >
      {/* Section Header */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-[#2E7D32] dark:bg-emerald-950/60 dark:text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Verified Contribution &amp; Performance Analytics</span>
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Clean threshold: ≥{config.cleanThresholdPct}% purity · Weight-weighted average
            </span>
          </div>
          <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
            My Recycling Performance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track individual bag purity, weight-based average purity, clean streaks, material weights, and verified rupee rewards.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSubmitBag}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2E7D32] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800 shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>+ Submit Recycling Bag</span>
        </button>
      </div>

      {/* 9 Performance Statistic Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1. Current Bag Purity Percentage */}
        <InfoPopover
          ariaLabel="Purity Percentage details"
          content={
            <div className="space-y-1.5">
              <div className="font-bold text-slate-900 dark:text-white">Purity Breakdown</div>
              <div className="flex justify-between"><span className="text-slate-500">Latest Bag Purity:</span><span className="font-mono font-bold">{perf.currentBagPurityPct !== null ? `${perf.currentBagPurityPct.toFixed(1)}%` : '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Purity Class:</span><span className="font-bold">{perf.currentBagPurityCategory || 'N/A'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Accepted Weight:</span><span className="font-mono text-emerald-700 dark:text-emerald-400">{perf.totalAcceptedWeightKg.toFixed(2)} kg</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Contaminated Weight:</span><span className="font-mono text-rose-600 dark:text-rose-400">{perf.totalRejectedWeightKg.toFixed(2)} kg</span></div>
              <div className="flex justify-between border-t border-slate-200 pt-1 dark:border-slate-700">
                <span className="text-slate-500">Active Multiplier:</span>
                <span className="font-mono font-bold">
                  {perf.currentBagPurityPct !== null ? getPurityQualityFactor(perf.currentBagPurityPct, config).label : 'N/A'}
                </span>
              </div>
            </div>
          }
        >
          <div className="eco-card cursor-pointer rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>Purity Percentage (Latest Bag)</span>
              <Award className="h-4 w-4 text-[#2E7D32] dark:text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
                {perf.currentBagPurityPct !== null ? `${perf.currentBagPurityPct.toFixed(1)}%` : '—'}
              </p>
              {perf.currentBagPurityCategory && (
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                    PURITY_BADGE_STYLES[perf.currentBagPurityCategory]
                  }`}
                >
                  {perf.currentBagPurityCategory}
                </span>
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Accepted ÷ Total Verified Bag Weight × 100
            </p>
          </div>
        </InfoPopover>

        {/* 2. Average Purity (Weight-Based) */}
        <div className="eco-card rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Average Purity (Weight-Based)</span>
            <Scale className="h-4 w-4 text-[#1565C0] dark:text-blue-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
              {perf.overallAveragePurityPct.toFixed(1)}%
            </p>
            {delta !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  delta >= 0
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {delta >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {delta >= 0 ? `+${delta.toFixed(1)}%` : `${delta.toFixed(1)}%`} vs prev mo
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            This month:{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {perf.monthlyAveragePurityPct > 0 ? `${perf.monthlyAveragePurityPct.toFixed(1)}%` : '—'}
            </span>{' '}
            · Prev:{' '}
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {perf.previousMonthAveragePurityPct > 0
                ? `${perf.previousMonthAveragePurityPct.toFixed(1)}%`
                : '—'}
            </span>
          </p>
        </div>

        {/* 3. Current Clean Bag Streak */}
        <InfoPopover
          ariaLabel="Clean Bag Streak details"
          align="right"
          content={
            <div className="space-y-1.5">
              <div className="font-bold text-slate-900 dark:text-white">Clean Bag Streak Progress</div>
              <div className="flex justify-between"><span className="text-slate-500">Current Streak:</span><span className="font-mono font-bold">{perf.currentCleanStreak} bags</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Longest Streak:</span><span className="font-mono font-bold">{perf.longestCleanStreak} bags</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Next Badge Milestone:</span><span className="font-mono font-bold text-amber-600">{nextMilestone} clean bags</span></div>
              <div className="flex justify-between border-t border-slate-200 pt-1 dark:border-slate-700">
                <span className="text-slate-500">Clean Bags Needed:</span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  {Math.max(0, nextMilestone - perf.currentCleanStreak)} more
                </span>
              </div>
            </div>
          }
        >
          <div className="eco-card cursor-pointer rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span>Current Clean Bag Streak</span>
              <Flame className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
                {perf.currentCleanStreak} bags
              </p>
              <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                Next milestone: {nextMilestone}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Consecutive verified bags with ≥{config.cleanThresholdPct}% purity
            </p>
          </div>
        </InfoPopover>

        {/* 4. Longest Clean Bag Streak */}
        <div className="eco-card rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Longest Clean Bag Streak</span>
            <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
              {perf.longestCleanStreak} bags
            </p>
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              {perf.unlockedMilestones.length}/{STREAK_MILESTONES.length} badges
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Last clean bag:{' '}
            {perf.lastVerifiedCleanBagDate
              ? new Date(perf.lastVerifiedCleanBagDate).toLocaleDateString('en-IN')
              : 'None yet'}
          </p>
        </div>

        {/* 5. Total Bags Recycled */}
        <div className="eco-card rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Total Bags Recycled</span>
            <Package className="h-4 w-4 text-[#2E7D32] dark:text-emerald-400" />
          </div>
          <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {perf.totalBagsVerified} verified
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {perf.totalBagsSubmitted} submitted · {perf.totalPendingBags} pending ·{' '}
            {perf.totalBagsRejected} rejected
          </p>
        </div>

        {/* 6. Total Clean Bags */}
        <div className="eco-card rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Total Clean Bags</span>
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
              {perf.totalCleanBags} / {totalEvaluatedClean}
            </p>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
              {perf.cleanBagSuccessPct.toFixed(1)}% success
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {perf.totalCleanBags} clean · {perf.totalNonCleanBags} non-clean bags
          </p>
        </div>

        {/* 7. Total Recycled Weight */}
        <div className="eco-card rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Total Recycled Weight (Accepted)</span>
            <Leaf className="h-4 w-4 text-[#2E7D32] dark:text-emerald-400" />
          </div>
          <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {perf.totalAcceptedWeightKg.toFixed(2)} kg
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Monthly: {perf.monthlyRecycledWeightKg.toFixed(1)} kg · Annual:{' '}
            {perf.annualRecycledWeightKg.toFixed(1)} kg · Contaminated:{' '}
            {perf.totalRejectedWeightKg.toFixed(2)} kg
          </p>
        </div>

        {/* 8. Total Money Earned */}
        <div className="eco-card rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span>Total Money Earned (Recycling)</span>
            <IndianRupee className="h-4 w-4 text-[#2E7D32] dark:text-emerald-400" />
          </div>
          <p className="font-mono-num mt-2 text-2xl font-bold text-[#2E7D32] dark:text-emerald-400">
            ₹{perf.lifetimeEarningsInr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Green (₹{config.greenBagRateInrPerKg}/kg): ₹{perf.greenBagEarningsInr.toFixed(2)} + Blue (₹{config.blueBagRateInrPerKg}/kg): ₹{perf.blueBagEarningsInr.toFixed(2)}
          </p>
        </div>

        {/* 9. Available Wallet Balance */}
        <InfoPopover
          ariaLabel="Wallet Balance breakdown"
          align="right"
          content={
            <div className="space-y-1.5">
              <div className="font-bold text-slate-900 dark:text-white">Wallet Summary</div>
              <div className="flex justify-between"><span className="text-slate-500">Available Balance:</span><span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">₹{perf.availableBalanceInr.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Pending Bags Est.:</span><span className="font-mono font-bold">₹{perf.pendingRewardsInr.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Reserved Withdrawals:</span><span className="font-mono font-bold">₹{reservedBalance.toFixed(2)}</span></div>
              <div className="flex justify-between border-t border-slate-200 pt-1 dark:border-slate-700"><span className="text-slate-500">Total Earned:</span><span className="font-mono font-bold">₹{perf.lifetimeEarningsInr.toFixed(2)}</span></div>
            </div>
          }
        >
          <div className="eco-card cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/30">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <span>Available Wallet Balance</span>
              <Wallet className="h-4 w-4 text-[#2E7D32] dark:text-emerald-400" />
            </div>
            <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
              ₹{perf.availableBalanceInr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="mt-1 text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
              Withdrawn ₹{perf.totalWithdrawnInr.toFixed(2)}
              {reservedBalance > 0 ? ` · Reserved ₹${reservedBalance.toFixed(2)}` : ''} · Pending bag est: +₹{perf.pendingRewardsInr.toFixed(2)}
            </p>
          </div>
        </InfoPopover>
      </div>

      {/* Graphs Row: Purity Improvement Graph + Monthly Recycling Weight Graph */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Purity Improvement Graph */}
        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Bag-by-Bag Purity Improvement Graph
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verified bag purity % chronologically (Clean line: {config.cleanThresholdPct}%)
              </p>
            </div>
            <span className="font-mono-num text-xs font-bold text-[#2E7D32] dark:text-emerald-400">
              {perf.overallAveragePurityPct.toFixed(1)}% weighted avg
            </span>
          </div>
          {purityTrendData.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-slate-400">
              No verified bags yet. Submit a bag to start tracking purity!
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={purityTrendData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                      borderColor: darkMode ? '#1e293b' : '#cbd5e1',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                    formatter={(val: number) => [`${val}%`, 'Purity']}
                  />
                  <ReferenceLine
                    y={config.cleanThresholdPct}
                    stroke="#2E7D32"
                    strokeDasharray="4 4"
                    label={{ value: `Clean ${config.cleanThresholdPct}%`, position: 'insideTopRight', fontSize: 10, fill: '#2E7D32' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="purityPct"
                    stroke="#1565C0"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#1565C0', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Monthly Recycling Weight Graph */}
        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Monthly Recycling Weight Graph
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Accepted recyclable kg vs contaminated kg per month
              </p>
            </div>
            <span className="font-mono-num text-xs font-bold text-slate-700 dark:text-slate-300">
              Submitted total: {perf.totalSubmittedWeightKg.toFixed(1)} kg
            </span>
          </div>
          {perf.monthlyWeightTrend.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-slate-400">
              No monthly verified weights recorded yet.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={perf.monthlyWeightTrend} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: axisTickColor, fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}kg`} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                      borderColor: darkMode ? '#1e293b' : '#cbd5e1',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="acceptedKg" name="Accepted (kg)" fill="#2E7D32" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="rejectedKg" name="Contaminated (kg)" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Clean Bag Streak Tracker + Waste Category Breakdown + Earnings Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Clean Bag Streak Tracker */}
        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Flame className="h-4 w-4 text-amber-500" />
              <span>Clean Bag Streak &amp; Milestones</span>
            </h3>
            <span className="font-mono-num text-xs font-bold text-amber-600 dark:text-amber-400">
              {perf.currentCleanStreak} / {nextMilestone} bags
            </span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Verified non-clean bags reset current streak, while unlocked badges stay saved forever. Pending &amp; rejected bags never affect your streak.
          </p>

          <div className="mt-3">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="eco-progress-bar h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="mt-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {progressPct}% toward {nextMilestone}-bag clean milestone badge
            </p>
          </div>

          <div className="mt-4 grid grid-cols-5 gap-1.5">
            {STREAK_MILESTONES.map((milestone) => {
              const unlocked = perf.unlockedMilestones.includes(milestone);
              return (
                <div
                  key={milestone}
                  className={`eco-card flex flex-col items-center rounded-lg border p-2 text-center ${
                    unlocked
                      ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200'
                      : 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-500'
                  }`}
                >
                  <Trophy className={`h-4 w-4 transition-transform duration-200 ${unlocked ? 'text-amber-500 hover:scale-110' : 'opacity-40'}`} />
                  <span className="mt-1 text-xs font-extrabold">{milestone}</span>
                  <span className="text-[9px] font-semibold">{unlocked ? 'Unlocked' : 'Badge'}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Waste Category Breakdown */}
        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Waste Category Breakdown (Verified kg)
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Weight composition tracked across verified bags (payout uses Green ₹{config.greenBagRateInrPerKg}/kg &amp; Blue ₹{config.blueBagRateInrPerKg}/kg)
          </p>
          <div className="mt-3 space-y-2.5">
            {WASTE_CATEGORIES.map((cat) => {
              const kg = perf.categoryWeightsKg[cat] || 0;
              const widthPct = kg > 0 ? Math.max(4, Math.round((kg / maxCategoryKg) * 100)) : 0;
              return (
                <div key={cat}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {WASTE_CATEGORY_LABELS[cat]}
                    </span>
                    <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                      {kg.toFixed(2)} kg
                    </span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`eco-progress-bar h-full rounded-full ${CATEGORY_COLORS[cat] || 'bg-emerald-500'}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Earnings Breakdown */}
        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Wallet &amp; Reward Earnings Breakdown
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Paid strictly by bag weight &amp; quality (≥90% 1.0× · 60–89% 0.5× · 40–59% 0.1×)
          </p>
          <div className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-emerald-50/70 px-3 py-2 dark:bg-emerald-950/30">
              <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                Green Bag Earnings (₹{config.greenBagRateInrPerKg}/kg)
              </span>
              <span className="font-mono-num font-bold text-[#2E7D32] dark:text-emerald-400">
                ₹{perf.greenBagEarningsInr.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-blue-50/70 px-3 py-2 dark:bg-blue-950/30">
              <span className="font-semibold text-blue-900 dark:text-blue-200">
                Blue Bag Earnings (₹{config.blueBagRateInrPerKg}/kg)
              </span>
              <span className="font-mono-num font-bold text-[#1565C0] dark:text-blue-400">
                ₹{perf.blueBagEarningsInr.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Total Verified Bag Earnings
              </span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                ₹{perf.lifetimeEarningsInr.toFixed(2)}
              </span>
            </div>
            <div className="border-t border-slate-200 pt-2 dark:border-slate-700 flex items-center justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Pending Bag Rewards (Est. at Full Pay)
              </span>
              <span className="font-mono-num font-bold text-blue-600 dark:text-blue-400">
                ₹{perf.pendingRewardsInr.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-600 dark:text-slate-300">
                Total Withdrawn to UPI
              </span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                ₹{perf.totalWithdrawnInr.toFixed(2)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Individual Bag Recycling History */}
      <div>
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Individual Bag Recycling History ({filteredBags.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every submitted bag counted once · Verified weights, purity %, streak impact &amp; linked rewards
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800">
              {(['all', 'green', 'blue'] as const).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setColorFilter(col)}
                  className={`rounded-lg px-2.5 py-1 capitalize transition ${
                    colorFilter === col
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {col === 'all' ? 'All Bags' : `${col}`}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800">
              {(['all', 'verified', 'pending', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 capitalize transition ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredBags.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No bags match this filter. Click &ldquo;+ Submit Recycling Bag&rdquo; to log a deposit!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-3">Bag ID &amp; Date</th>
                  <th className="px-3 py-2.5">Material &amp; Color</th>
                  <th className="px-3 py-2.5 text-right">Submitted</th>
                  <th className="px-3 py-2.5 text-right">Verified (Acc / Rej)</th>
                  <th className="px-3 py-2.5 text-right">Purity %</th>
                  <th className="px-3 py-2.5">Status &amp; Streak</th>
                  <th className="py-2.5 pl-3 text-right">Reward Credited</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredBags.map((bag) => {
                  const cleanMet =
                    bag.status === 'verified' &&
                    typeof bag.purityPct === 'number' &&
                    bag.purityPct >= config.cleanThresholdPct;
                  const ratePerKg = getBagColorRatePerKg(bag.bagColor, config);
                  const qualityInfo =
                    bag.status === 'verified' && typeof bag.purityPct === 'number'
                      ? getPurityQualityFactor(bag.purityPct, config)
                      : null;
                  return (
                    <tr
                      key={bag.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 pr-3">
                        <p className="font-mono font-bold text-slate-900 dark:text-white">
                          {bag.id}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {new Date(bag.verifiedAt || bag.submittedAt).toLocaleDateString('en-IN')} ·{' '}
                          {bag.kioskName}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            bag.bagColor === 'green'
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                          }`}
                        >
                          {bag.bagColor} · ₹{ratePerKg}/kg
                        </span>
                        <span className="ml-1.5 font-semibold text-slate-700 dark:text-slate-300">
                          {WASTE_CATEGORY_LABELS[bag.wasteCategory]}
                        </span>
                      </td>
                      <td className="font-mono-num px-3 py-3 text-right text-slate-700 dark:text-slate-300">
                        {bag.submittedWeightKg.toFixed(2)} kg
                      </td>
                      <td className="font-mono-num px-3 py-3 text-right text-slate-700 dark:text-slate-300">
                        {bag.status === 'verified' && bag.measuredWeightKg !== undefined ? (
                          <>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {bag.measuredWeightKg.toFixed(2)} kg
                            </span>
                            <span className="block text-[10px] text-slate-400">
                              +{bag.acceptedWeightKg?.toFixed(2)} / -{bag.rejectedWeightKg?.toFixed(2)} kg
                            </span>
                          </>
                        ) : (
                          <span className="text-slate-400">Awaiting scale</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        {bag.status === 'verified' && typeof bag.purityPct === 'number' ? (
                          <div className="inline-flex flex-col items-end gap-0.5">
                            <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                              {bag.purityPct.toFixed(1)}%
                            </span>
                            {bag.purityCategory && (
                              <span
                                className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${
                                  PURITY_BADGE_STYLES[bag.purityCategory]
                                }`}
                              >
                                {bag.purityCategory}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {bag.status === 'verified' ? (
                          <div className="space-y-0.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                cleanMet
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              }`}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {cleanMet ? 'Clean (+Streak)' : 'Verified (Non-Clean)'}
                            </span>
                            {bag.verificationNotes && (
                              <p className="max-w-[200px] truncate text-[10px] text-slate-400" title={bag.verificationNotes}>
                                {bag.verificationNotes}
                              </p>
                            )}
                          </div>
                        ) : bag.status === 'pending' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                            <Clock className="h-3 w-3" />
                            Pending Worker Check
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            <XCircle className="h-3 w-3" />
                            Rejected (₹0)
                          </span>
                        )}
                      </td>
                      <td className="font-mono-num py-3 pl-3 text-right">
                        {bag.status === 'verified' ? (
                          <div>
                            <span className="font-bold text-[#2E7D32] dark:text-emerald-400">
                              +₹{(bag.rewardCreditedAmount || 0).toFixed(2)}
                            </span>
                            <p className="text-[10px] text-slate-400">
                              {(bag.measuredWeightKg ?? bag.submittedWeightKg).toFixed(1)}kg × ₹
                              {bag.rewardBreakdown?.ratePerKgInr ?? ratePerKg}/kg ×{' '}
                              {(bag.rewardBreakdown?.qualityFactor ?? qualityInfo?.factor ?? 1).toFixed(1)}×{' '}
                              ({qualityInfo?.label.split(' ')[0] || 'Pay'})
                            </p>
                          </div>
                        ) : bag.status === 'pending' ? (
                          <div>
                            <span className="font-bold text-blue-600 dark:text-blue-400">
                              Est. ₹{estimatePendingBagReward(bag, config).toFixed(2)}
                            </span>
                            <p className="text-[10px] text-slate-400">
                              Est: {bag.submittedWeightKg.toFixed(1)}kg × ₹{ratePerKg}/kg (at 1.0×)
                            </p>
                          </div>
                        ) : (
                          <div>
                            <span className="text-slate-400">₹0.00</span>
                            <p className="text-[10px] text-rose-400">Rejected (0×)</p>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
