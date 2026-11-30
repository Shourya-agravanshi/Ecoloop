import React, { useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronUp,
  Crown,
  Flame,
  HelpCircle,
  Info,
  Medal,
  Package,
  Scale,
  Search,
  Sparkles,
  Star,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import type {
  LeaderboardEntry,
  LeaderboardPeriod,
  PointsRuleConfig,
  ScoringConfig,
} from '../types';
import { DEFAULT_SCORING_CONFIG } from '../utils/leaderboardScoring';
import { InfoPopover } from './common/InteractiveUI';

interface LeaderboardProps {
  currentResidentId?: string;
  leaderboardEntries: LeaderboardEntry[];
  period: LeaderboardPeriod;
  onPeriodChange: (period: LeaderboardPeriod) => void;
  pointsConfig: PointsRuleConfig[];
  scoringConfig?: ScoringConfig;
  onOpenCertificates?: () => void;
}

const PERIOD_TITLE: Record<LeaderboardPeriod, string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  annual: 'Yearly',
  all_time: 'All-Time',
};

export const Leaderboard: React.FC<LeaderboardProps> = ({
  currentResidentId,
  leaderboardEntries,
  period,
  onPeriodChange,
  scoringConfig = DEFAULT_SCORING_CONFIG,
  onOpenCertificates,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSociety, setSelectedSociety] = useState<string>('all');
  const [showPointsGuide, setShowPointsGuide] = useState(false);
  const [selectedBreakdownEntry, setSelectedBreakdownEntry] = useState<LeaderboardEntry | null>(null);

  const periodWord = PERIOD_TITLE[period];
  const societies = Array.from(new Set(leaderboardEntries.map((e) => e.society))).filter(Boolean);

  // Ranked podium & table use identical backend-sorted list; society/search filters apply cleanly
  const filteredEntries = leaderboardEntries.filter((entry) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      entry.name.toLowerCase().includes(q) ||
      entry.society.toLowerCase().includes(q) ||
      entry.flatNumber.toLowerCase().includes(q);
    const matchesSociety = selectedSociety === 'all' || entry.society === selectedSociety;
    return matchesSearch && matchesSociety;
  });

  const userEntry = leaderboardEntries.find((e) => e.residentId === currentResidentId);
  const top1 = leaderboardEntries[0];
  const top2 = leaderboardEntries[1];
  const top3 = leaderboardEntries[2];

  const getPeriodLabel = () => {
    switch (period) {
      case 'weekly':
        return 'Weekly Leaderboard (Current Week Verified Contributions)';
      case 'monthly':
        return 'Monthly Leaderboard (Current Month Verified Contributions)';
      case 'annual':
        return 'Yearly Leaderboard (Current Year Verified Contributions)';
      case 'all_time':
      default:
        return 'All-Time Leaderboard (Lifetime Verified Contributions)';
    }
  };

  const renderPodiumStats = (entry: LeaderboardEntry, accentClass: string) => (
    <div className={`mt-3 w-full py-2.5 px-3 rounded-xl border ${accentClass}`}>
      <span className="text-lg font-extrabold font-mono block">
        {entry.points.toFixed(entry.points % 1 === 0 ? 0 : 1)} {periodWord} pts
      </span>
      <p className="text-[11px] font-medium opacity-90 mt-0.5">
        {entry.totalKg.toFixed(1)} kg · {entry.verifiedBags} bags · {entry.averagePurityPct.toFixed(1)}% purity
      </p>
      <p className="text-[10px] font-semibold opacity-80 mt-0.5">
        🔥 {entry.weeklyStreak} clean bag streak · Click for breakdown
      </p>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header Banner & Period Controls */}
      <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 dark:from-slate-950 dark:via-emerald-950/80 dark:to-slate-950 border border-transparent dark:border-emerald-800/40 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-12 bottom-0 opacity-15 pointer-events-none">
          <Trophy className="w-56 h-56 text-amber-300" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/15 backdrop-blur-md rounded-full text-xs font-semibold text-emerald-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>Verified Database Scoring · Formula v{scoringConfig.version}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Community Recycling Leaderboard
            </h1>
            <p className="text-sm text-emerald-100/90 leading-relaxed">
              Every score is calculated automatically on the server from verified bags, accepted recyclable weight, purity percentage, and clean bag streaks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {onOpenCertificates && (
              <button
                type="button"
                onClick={onOpenCertificates}
                className="px-4 py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg transition"
              >
                <Award className="h-4 w-4" />
                <span>Continuous Cleaning Certificates</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowPointsGuide(!showPointsGuide)}
              className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-white text-xs font-bold flex items-center gap-1.5 transition"
              title="How Points Work"
            >
              <HelpCircle className="h-4 w-4" />
              <span>Scoring Formula</span>
            </button>
          </div>
        </div>

        {/* Period Selector Tabs */}
        <div className="mt-8 pt-6 border-t border-emerald-700/50 flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex p-1 bg-emerald-950/40 backdrop-blur-md rounded-2xl border border-emerald-600/30">
            <button
              type="button"
              onClick={() => onPeriodChange('weekly')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                period === 'weekly'
                  ? 'bg-white text-emerald-950 shadow-md'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              <span>Weekly</span>
            </button>
            <button
              type="button"
              onClick={() => onPeriodChange('monthly')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                period === 'monthly'
                  ? 'bg-white text-emerald-950 shadow-md'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              <Medal className="h-3.5 w-3.5 text-indigo-500" />
              <span>Monthly</span>
            </button>
            <button
              type="button"
              onClick={() => onPeriodChange('annual')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                period === 'annual'
                  ? 'bg-white text-emerald-950 shadow-md'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              <Crown className="h-3.5 w-3.5 text-amber-500" />
              <span>Yearly</span>
            </button>
            <button
              type="button"
              onClick={() => onPeriodChange('all_time')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                period === 'all_time'
                  ? 'bg-white text-emerald-950 shadow-md'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              <Star className="h-3.5 w-3.5 text-emerald-500" />
              <span>All-Time</span>
            </button>
          </div>

          <div className="text-xs text-emerald-200/90 font-medium flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>{getPeriodLabel()}</span>
          </div>
        </div>
      </div>

      {/* Points Guide Collapsible Section */}
      {showPointsGuide && (
        <div className="p-5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
              <Info className="h-4 w-4 text-emerald-600" />
              Transparent Recycling Scoring Formula (Admin Configured · v{scoringConfig.version})
            </h3>
            <button
              type="button"
              onClick={() => setShowPointsGuide(false)}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Dismiss
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            <strong>Total Points = Weight Points + Bag Points + Purity Bonus + Consistency Bonus</strong>.
            Only verified bags and accepted recyclable weights qualify; pending and rejected bags earn 0 points. Tie-breaks: Accepted Weight → Average Purity → Clean Verified Bags.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Accepted Weight</span>
              <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                {scoringConfig.enableWeightPoints ? `+${scoringConfig.pointsPerKg} pts / kg` : 'Disabled'}
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Per kg of verified accepted recyclables
              </p>
            </div>
            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Verified Bag</span>
              <span className="text-base font-extrabold text-blue-600 dark:text-blue-400 font-mono">
                {scoringConfig.enableBagPoints ? `+${scoringConfig.pointsPerVerifiedBag} pts / bag` : 'Disabled'}
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Participation points per verified deposit
              </p>
            </div>
            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Purity Quality Bonus</span>
              <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                {scoringConfig.enablePurityBonus
                  ? `≥${scoringConfig.highPurityMinPct}%: +${Math.round(scoringConfig.highPurityBonusMultiplier * 100)}% · ≥${scoringConfig.mediumPurityMinPct}%: +${Math.round(scoringConfig.mediumPurityBonusMultiplier * 100)}%`
                  : 'Disabled'}
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Bonus on weight points (&lt;{scoringConfig.mediumPurityMinPct}%: 0%)
              </p>
            </div>
            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">Consistency Streaks</span>
              <span className="text-sm font-extrabold text-amber-600 dark:text-amber-400 font-mono">
                {scoringConfig.enableConsistencyBonus
                  ? `5 Clean: +${scoringConfig.streak5BonusPoints} · 10 Clean: +${scoringConfig.streak10BonusPoints}`
                  : 'Disabled'}
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Consecutive clean bags (≥{scoringConfig.cleanThresholdPct}% purity)
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Current Resident Standing Card */}
      {userEntry && (
        <div className="bg-emerald-50/70 dark:bg-slate-900 border-2 border-emerald-500/40 dark:border-emerald-600/40 rounded-2xl p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative">
                <img
                  src={
                    userEntry.avatarUrl ||
                    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                  }
                  alt={userEntry.name}
                  className="w-14 h-14 rounded-2xl object-cover ring-4 ring-emerald-500/30 dark:ring-emerald-500/40"
                />
                <div className="absolute -bottom-2 -right-2 px-2 py-0.5 bg-emerald-600 text-white text-[11px] font-extrabold rounded-full shadow">
                  #{userEntry.rank}
                </div>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {userEntry.name}
                  </h3>
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 text-[10px] font-bold rounded-full">
                    You
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedBreakdownEntry(userEntry)}
                    className="px-2 py-0.5 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold rounded-full hover:bg-emerald-100 transition"
                  >
                    View Score Breakdown
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                  {userEntry.society} · {userEntry.flatNumber}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    ★ {userEntry.points.toFixed(userEntry.points % 1 === 0 ? 0 : 1)} {periodWord} Points
                  </span>
                  <span className="text-slate-400">|</span>
                  <span className="text-slate-700 dark:text-slate-200 font-medium">
                    ♻ {userEntry.totalKg.toFixed(1)} kg ({periodWord} Recycled Weight)
                  </span>
                  <span className="text-slate-400">|</span>
                  <span className="text-slate-700 dark:text-slate-200 font-medium">
                    {userEntry.verifiedBags} verified bags · {userEntry.averagePurityPct.toFixed(1)}% avg purity
                  </span>
                  <span className="text-slate-400">|</span>
                  <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                    <Flame className="h-3 w-3" /> {userEntry.weeklyStreak} Clean Streak
                  </span>
                </div>
              </div>
            </div>

            <div className="w-full sm:w-auto p-3.5 bg-white dark:bg-slate-800/90 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between sm:justify-start gap-4 shadow-sm">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400 block">
                    Next Ranking Milestone
                  </span>
                  {userEntry.rank === 1 ? (
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <Crown className="h-3.5 w-3.5" /> You are #1 Leader!
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Only <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">{userEntry.pointsToNextRank} points</span> to reach #{userEntry.rank - 1}!
                    </span>
                  )}
                </div>
              </div>
              <ChevronUp className="h-5 w-5 text-emerald-500 dark:text-emerald-400 animate-bounce" />
            </div>
          </div>
        </div>
      )}

      {/* Top 3 Visual Podium (Identical order & stats to Standings Table) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 items-end">
        {top2 && (
          <button
            type="button"
            onClick={() => setSelectedBreakdownEntry(top2)}
            className="group eco-card order-2 md:order-1 relative p-6 bg-slate-50 dark:bg-slate-900 border-2 border-slate-300 dark:border-slate-700 rounded-3xl shadow-md text-center flex flex-col items-center hover:border-emerald-400 cursor-pointer"
          >
            <div className="absolute -top-4 px-3 py-1 bg-slate-300 dark:bg-slate-800 dark:border dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-full text-xs font-extrabold shadow flex items-center gap-1 transition-transform duration-200 group-hover:scale-105">
              <Medal className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>🥈 2nd Position · Silver</span>
            </div>
            <img
              src={
                top2.avatarUrl ||
                'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80'
              }
              alt={top2.name}
              className="w-16 h-16 rounded-2xl object-cover ring-4 ring-slate-300 dark:ring-slate-600 mt-2 shadow-sm transition-transform duration-200 group-hover:scale-105"
            />
            <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white line-clamp-1">
              {top2.name} {top2.residentId === currentResidentId && '(You)'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1 font-medium">
              {top2.society} · {top2.flatNumber}
            </p>
            {renderPodiumStats(
              top2,
              'bg-slate-200/80 dark:bg-slate-800/90 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100'
            )}
          </button>
        )}

        {top1 && (
          <button
            type="button"
            onClick={() => setSelectedBreakdownEntry(top1)}
            className="group eco-card order-1 md:order-2 relative p-7 bg-amber-50/70 dark:bg-slate-900 border-2 border-amber-400 dark:border-amber-500/70 rounded-3xl shadow-xl text-center flex flex-col items-center md:-translate-y-2 hover:border-emerald-500 cursor-pointer"
          >
            <div className="absolute -top-5 px-4 py-1.5 bg-gradient-to-r from-amber-500 to-yellow-500 text-white rounded-full text-xs font-extrabold shadow-lg flex items-center gap-1.5 transition-transform duration-200 group-hover:scale-105">
              <Crown className="h-4 w-4 text-white" />
              <span>🥇 1st Position · Society Champion</span>
            </div>
            <div className="relative mt-2">
              <img
                src={
                  top1.avatarUrl ||
                  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80'
                }
                alt={top1.name}
                className="w-20 h-20 rounded-2xl object-cover ring-4 ring-amber-400 dark:ring-amber-500 shadow-md transition-transform duration-200 group-hover:scale-105"
              />
              <div className="absolute -bottom-2 -right-2 p-1.5 bg-amber-500 text-white rounded-full shadow transition-transform duration-200 group-hover:rotate-12">
                <Crown className="h-4 w-4" />
              </div>
            </div>
            <h3 className="mt-3 text-lg font-extrabold text-slate-900 dark:text-white line-clamp-1">
              {top1.name} {top1.residentId === currentResidentId && '(You)'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 font-medium line-clamp-1">
              {top1.society} · {top1.flatNumber}
            </p>
            {renderPodiumStats(
              top1,
              'bg-amber-100/80 dark:bg-amber-950/70 border-amber-300 dark:border-amber-700/80 text-amber-900 dark:text-amber-300'
            )}
          </button>
        )}

        {top3 && (
          <button
            type="button"
            onClick={() => setSelectedBreakdownEntry(top3)}
            className="group eco-card order-3 relative p-6 bg-amber-50/40 dark:bg-slate-900 border-2 border-amber-600/40 dark:border-amber-700/60 rounded-3xl shadow-md text-center flex flex-col items-center hover:border-emerald-400 cursor-pointer"
          >
            <div className="absolute -top-4 px-3 py-1 bg-amber-700 text-white rounded-full text-xs font-extrabold shadow flex items-center gap-1 transition-transform duration-200 group-hover:scale-105">
              <Medal className="h-3.5 w-3.5 text-amber-200" />
              <span>🥉 3rd Position · Bronze</span>
            </div>
            <img
              src={
                top3.avatarUrl ||
                'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
              }
              alt={top3.name}
              className="w-16 h-16 rounded-2xl object-cover ring-4 ring-amber-600/30 dark:ring-amber-700/50 mt-2 shadow-sm transition-transform duration-200 group-hover:scale-105"
            />
            <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white line-clamp-1">
              {top3.name} {top3.residentId === currentResidentId && '(You)'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1 font-medium">
              {top3.society} · {top3.flatNumber}
            </p>
            {renderPodiumStats(
              top3,
              'bg-amber-100/50 dark:bg-slate-800/90 border-amber-200 dark:border-slate-700 text-amber-900 dark:text-amber-400'
            )}
          </button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search resident, flat, or society..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="w-full sm:w-auto flex items-center gap-3">
          <span className="text-xs text-slate-400 shrink-0">Society / Block:</span>
          <select
            value={selectedSociety}
            onChange={(e) => setSelectedSociety(e.target.value)}
            className="w-full sm:w-auto text-xs px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="all">All Societies &amp; Blocks</option>
            {societies.map((soc) => (
              <option key={soc} value={soc}>
                {soc}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ranked Leaderboard Table */}
      <div className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {periodWord} Society Standings ({filteredEntries.length} Contenders)
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Click any resident row to view full point calculation breakdown
          </span>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
            No verified recycling records match the selected period or filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 text-center w-16">Rank</th>
                  <th className="py-3 px-4">Resident</th>
                  <th className="py-3 px-4">Society / Flat</th>
                  <th className="py-3 px-4 text-right">{periodWord} Recycled Weight</th>
                  <th className="py-3 px-4 text-center">Verified Bags</th>
                  <th className="py-3 px-4 text-center">Avg Purity</th>
                  <th className="py-3 px-4 text-center">Clean Streak</th>
                  <th className="py-3 px-4 text-right">{periodWord} Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-sm">
                {filteredEntries.map((entry) => {
                  const isCurrent = entry.residentId === currentResidentId;
                  const isTop1 = entry.rank === 1;
                  const isTop2 = entry.rank === 2;
                  const isTop3 = entry.rank === 3;

                  return (
                    <tr
                      key={entry.residentId}
                      onClick={() => setSelectedBreakdownEntry(entry)}
                      className={`eco-row-hover cursor-pointer ${
                        isCurrent
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/40 font-semibold hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <td className="py-3.5 px-4 text-center">
                        {isTop1 ? (
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-400 text-white font-extrabold text-xs shadow-sm">
                            1
                          </span>
                        ) : isTop2 ? (
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-slate-300 text-slate-800 font-extrabold text-xs shadow-sm">
                            2
                          </span>
                        ) : isTop3 ? (
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-700 text-white font-extrabold text-xs shadow-sm">
                            3
                          </span>
                        ) : (
                          <span className="font-mono text-xs font-bold text-slate-400">
                            #{entry.rank}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={
                              entry.avatarUrl ||
                              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80'
                            }
                            alt={entry.name}
                            className="w-10 h-10 rounded-xl object-cover ring-2 ring-slate-200 dark:ring-slate-700"
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {entry.name}
                              </span>
                              {isCurrent && (
                                <span className="px-1.5 py-0.2 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded text-[10px] font-bold">
                                  You
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-medium underline decoration-dotted">
                              Click for score breakdown
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                          {entry.society}
                        </p>
                        <p className="text-[11px] text-slate-400">{entry.flatNumber}</p>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                        {entry.totalKg.toFixed(1)} kg
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {entry.verifiedBags}
                      </td>

                      <td className="py-3.5 px-4 text-center font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                        {entry.verifiedBags > 0 ? `${entry.averagePurityPct.toFixed(1)}%` : '—'}
                      </td>

                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                          <Flame className="h-3.5 w-3.5" />
                          {entry.weeklyStreak} bags
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <InfoPopover
                          align="right"
                          ariaLabel={`Score breakdown for ${entry.name}`}
                          content={
                            <div className="space-y-1.5 text-left">
                              <div className="font-bold text-slate-900 dark:text-white">{entry.name} · Score Breakdown</div>
                              <div className="flex justify-between"><span className="text-slate-500">Weight Points:</span><span className="font-mono font-bold">+{entry.scoreBreakdown.weightPoints.toFixed(1)}</span></div>
                              <div className="flex justify-between"><span className="text-slate-500">Bag Participation:</span><span className="font-mono font-bold">+{entry.scoreBreakdown.bagPoints.toFixed(1)}</span></div>
                              <div className="flex justify-between"><span className="text-slate-500">Purity Bonus:</span><span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">+{entry.scoreBreakdown.purityBonusPoints.toFixed(1)}</span></div>
                              <div className="flex justify-between"><span className="text-slate-500">Consistency Bonus:</span><span className="font-mono font-bold text-amber-600">+{entry.scoreBreakdown.consistencyBonusPoints.toFixed(1)}</span></div>
                              <div className="flex justify-between border-t border-slate-200 pt-1 dark:border-slate-700">
                                <span className="font-bold text-slate-700 dark:text-slate-200">Total Points:</span>
                                <span className="font-mono font-extrabold text-emerald-700 dark:text-emerald-300">{entry.points.toFixed(entry.points % 1 === 0 ? 0 : 1)}</span>
                              </div>
                            </div>
                          }
                        >
                          <div className="eco-btn inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 dark:bg-emerald-950/50 rounded-xl border border-emerald-200 dark:border-emerald-800/60">
                            <Star className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 fill-emerald-500" />
                            <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 font-mono">
                              {entry.points.toFixed(entry.points % 1 === 0 ? 0 : 1)}
                            </span>
                          </div>
                        </InfoPopover>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Individual Resident Score Breakdown Modal */}
      {selectedBreakdownEntry && (
        <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="eco-modal-panel w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {periodWord} Score Calculation Breakdown
                </span>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {selectedBreakdownEntry.name} (#{selectedBreakdownEntry.rank})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedBreakdownEntry.society} · {selectedBreakdownEntry.flatNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBreakdownEntry(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2 pb-2">
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Accepted Weight
                  </span>
                  <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                    {selectedBreakdownEntry.scoreBreakdown.acceptedWeightKg.toFixed(1)} kg
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Verified Bags
                  </span>
                  <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                    {selectedBreakdownEntry.scoreBreakdown.verifiedBagsCount} bags
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Average Purity
                  </span>
                  <span className="font-mono text-base font-bold text-slate-900 dark:text-white">
                    {selectedBreakdownEntry.scoreBreakdown.averagePurityPct.toFixed(1)}%
                  </span>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Current Clean Streak
                  </span>
                  <span className="font-mono text-base font-bold text-amber-600 dark:text-amber-400">
                    {selectedBreakdownEntry.scoreBreakdown.cleanStreak} bags
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                  <Scale className="h-3.5 w-3.5 text-emerald-600" />
                  Weight Points ({selectedBreakdownEntry.scoreBreakdown.acceptedWeightKg.toFixed(1)} kg)
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  +{selectedBreakdownEntry.scoreBreakdown.weightPoints}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                  <Package className="h-3.5 w-3.5 text-blue-600" />
                  Bag Points ({selectedBreakdownEntry.scoreBreakdown.verifiedBagsCount} verified)
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  +{selectedBreakdownEntry.scoreBreakdown.bagPoints}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Purity Bonus ({selectedBreakdownEntry.scoreBreakdown.averagePurityPct.toFixed(1)}% avg)
                </span>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                  +{selectedBreakdownEntry.scoreBreakdown.purityBonusPoints}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 dark:bg-slate-800/60">
                <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                  <Flame className="h-3.5 w-3.5 text-amber-500" />
                  Consistency / Streak Bonus
                </span>
                <span className="font-mono font-bold text-amber-700 dark:text-amber-400">
                  +{selectedBreakdownEntry.scoreBreakdown.consistencyBonusPoints}
                </span>
              </div>

              {selectedBreakdownEntry.scoreBreakdown.adjustmentPoints !== 0 && (
                <div className="flex items-center justify-between rounded-xl bg-indigo-50 px-3.5 py-2.5 dark:bg-indigo-950/40">
                  <span className="font-semibold text-indigo-800 dark:text-indigo-200">
                    Audited Admin Adjustment
                  </span>
                  <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                    {selectedBreakdownEntry.scoreBreakdown.adjustmentPoints >= 0 ? '+' : ''}
                    {selectedBreakdownEntry.scoreBreakdown.adjustmentPoints}
                  </span>
                </div>
              )}

              <div className="mt-2 border-t border-slate-200 pt-3 dark:border-slate-700 flex items-center justify-between">
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Total {periodWord} Points
                </span>
                <span className="font-mono text-xl font-extrabold text-[#2E7D32] dark:text-emerald-400">
                  {selectedBreakdownEntry.scoreBreakdown.totalPoints} pts
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
