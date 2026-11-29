import React, { useState } from 'react';
import {
  Award,
  ChevronUp,
  Crown,
  Flame,
  Gift,
  HelpCircle,
  Info,
  Medal,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import type {
  LeaderboardEntry,
  LeaderboardPeriod,
  PointsRuleConfig,
} from '../types';

interface LeaderboardProps {
  currentResidentId?: string;
  leaderboardEntries: LeaderboardEntry[];
  period: LeaderboardPeriod;
  onPeriodChange: (period: LeaderboardPeriod) => void;
  pointsConfig: PointsRuleConfig[];
  onOpenCertificates?: () => void;
  onOpenRewards?: () => void;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({
  currentResidentId,
  leaderboardEntries,
  period,
  onPeriodChange,
  pointsConfig,
  onOpenCertificates,
  onOpenRewards,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSociety, setSelectedSociety] = useState<string>('all');
  const [showPointsGuide, setShowPointsGuide] = useState(false);

  // Societies list
  const societies = Array.from(new Set(leaderboardEntries.map((e) => e.society))).filter(Boolean);

  // Filtered entries
  const filteredEntries = leaderboardEntries.filter((entry) => {
    const matchesSearch =
      entry.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.society.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.flatNumber.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSociety = selectedSociety === 'all' || entry.society === selectedSociety;
    return matchesSearch && matchesSociety;
  });

  // Current user's entry
  const userEntry = leaderboardEntries.find((e) => e.residentId === currentResidentId);

  // Top 3 entries
  const top1 = leaderboardEntries[0];
  const top2 = leaderboardEntries[1];
  const top3 = leaderboardEntries[2];

  const getPeriodLabel = () => {
    switch (period) {
      case 'weekly':
        return 'Weekly Leaderboard (Resets every Monday)';
      case 'monthly':
        return 'Monthly Leaderboard (November 2026 Awards)';
      case 'annual':
        return 'Annual Leaderboard (2026 Society Honors)';
      case 'all_time':
      default:
        return 'All-Time Sustainability Hall of Fame';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner & Period Controls */}
      <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 dark:from-slate-950 dark:via-emerald-950/80 dark:to-slate-950 border border-transparent dark:border-emerald-800/40 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        {/* Subtle decorative glow */}
        <div className="absolute -right-16 -top-16 w-64 h-64 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-12 bottom-0 opacity-15 pointer-events-none">
          <Trophy className="w-56 h-56 text-amber-300" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/15 backdrop-blur-md rounded-full text-xs font-semibold text-emerald-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>Gamified Recycling & Environmental Contributions</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Community Recycling Leaderboard
            </h1>
            <p className="text-sm text-emerald-100/90 leading-relaxed">
              Earn verified points for recycling plastic, paper, glass, and metal, proper waste
              segregation, and cleanup drives. Top performers receive certificates and society rewards!
            </p>
          </div>

          {/* Quick Action Badges */}
          <div className="flex flex-wrap items-center gap-3">
            {onOpenCertificates && (
              <button
                onClick={onOpenCertificates}
                className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg transition"
              >
                <Trophy className="h-4 w-4" />
                <span>My Certificates</span>
              </button>
            )}
            {onOpenRewards && (
              <button
                onClick={onOpenRewards}
                className="px-4 py-2.5 bg-white/20 hover:bg-white/30 backdrop-blur-md text-white rounded-xl text-xs font-bold flex items-center gap-2 transition"
              >
                <Gift className="h-4 w-4" />
                <span>Redeem Rewards</span>
              </button>
            )}
            <button
              onClick={() => setShowPointsGuide(!showPointsGuide)}
              className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-white transition"
              title="How Points Work"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Period Selector Tabs */}
        <div className="mt-8 pt-6 border-t border-emerald-700/50 flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex p-1 bg-emerald-950/40 backdrop-blur-md rounded-2xl border border-emerald-600/30">
            <button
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
              onClick={() => onPeriodChange('annual')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                period === 'annual'
                  ? 'bg-white text-emerald-950 shadow-md'
                  : 'text-emerald-100/80 hover:text-white'
              }`}
            >
              <Crown className="h-3.5 w-3.5 text-amber-500" />
              <span>Annual</span>
            </button>
            <button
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
        <div className="p-5 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl animate-fadeIn space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
              <Info className="h-4 w-4 text-emerald-600" />
              Official Points & Reward Values (Configured by Municipal Sustainability Board)
            </h3>
            <button
              onClick={() => setShowPointsGuide(false)}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Dismiss
            </button>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Points are awarded strictly after verification by an authorized worker or pilot admin.
            Weights are weighed at doorstep or kiosks.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {pointsConfig.map((rule) => (
              <div
                key={rule.activity}
                className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  {rule.unit === 'kg' ? 'Per Kilogram' : 'Per Event'}
                </span>
                <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400 font-mono">
                  +{rule.pointsPerUnit} pts
                </span>
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-0.5 line-clamp-1">
                  {rule.labelEn}
                </h4>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                  {rule.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Current Resident Standing Card */}
      {userEntry && (
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-amber-50 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/40 border-2 border-emerald-500/40 dark:border-emerald-500/30 rounded-2xl p-5 shadow-sm">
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
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {userEntry.name}
                  </h3>
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 dark:border dark:border-emerald-800/60 text-[10px] font-bold rounded-full">
                    You
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {userEntry.society} · {userEntry.flatNumber}
                </p>
                <div className="mt-1 flex items-center gap-3 text-xs">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    ★ {userEntry.points} {period} pts
                  </span>
                  <span className="text-slate-400">|</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    ♻ {userEntry.totalKg} kg Recycled
                  </span>
                  <span className="text-slate-400">|</span>
                  <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1">
                    <Flame className="h-3 w-3" /> {userEntry.weeklyStreak} Wk Streak
                  </span>
                </div>
              </div>
            </div>

            {/* Next Rank Motivation Pill */}
            <div className="w-full sm:w-auto p-3.5 bg-white dark:bg-slate-950/90 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between sm:justify-start gap-4 shadow-sm">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    Next Ranking Milestone
                  </span>
                  {userEntry.rank === 1 ? (
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                      <Crown className="h-3.5 w-3.5" /> You are #1 Leader! Defend your spot!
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

      {/* Top 3 Visual Podium */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 items-end">
        {/* 2nd Place: Silver (Order on mobile: 2nd, but in standard podium: 2, 1, 3) */}
        {top2 && (
          <div className="order-2 md:order-1 relative p-6 bg-gradient-to-b from-slate-100 to-white dark:from-slate-800/90 dark:via-slate-900 dark:to-slate-900 border-2 border-slate-300 dark:border-slate-700/80 rounded-3xl shadow-md text-center flex flex-col items-center">
            <div className="absolute -top-4 px-3 py-1 bg-slate-300 dark:bg-slate-800 dark:border dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-full text-xs font-extrabold shadow flex items-center gap-1">
              <Medal className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>🥈 2nd Position · Silver</span>
            </div>
            <img
              src={
                top2.avatarUrl ||
                'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80'
              }
              alt={top2.name}
              className="w-16 h-16 rounded-2xl object-cover ring-4 ring-slate-300 dark:ring-slate-600 mt-2 shadow-sm"
            />
            <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white line-clamp-1">
              {top2.name} {top2.residentId === currentResidentId && '(You)'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
              {top2.society}
            </p>
            <div className="mt-3 w-full py-2 bg-slate-50 dark:bg-slate-800/90 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-lg font-extrabold text-slate-700 dark:text-slate-100 font-mono">
                {top2.points} pts
              </span>
              <p className="text-[11px] text-slate-400">{top2.totalKg} kg Recycled</p>
            </div>
          </div>
        )}

        {/* 1st Place: Gold Champion */}
        {top1 && (
          <div className="order-1 md:order-2 relative p-7 bg-gradient-to-b from-amber-50 via-white to-amber-50/50 dark:from-amber-950/30 dark:via-slate-900 dark:to-slate-900 border-2 border-amber-400 dark:border-amber-500/60 rounded-3xl shadow-xl text-center flex flex-col items-center md:-translate-y-2">
            <div className="absolute -top-5 px-4 py-1.5 bg-gradient-to-r from-amber-500 to-yellow-500 text-white rounded-full text-xs font-extrabold shadow-lg flex items-center gap-1.5">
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
                className="w-20 h-20 rounded-2xl object-cover ring-4 ring-amber-400 dark:ring-amber-500 shadow-md"
              />
              <div className="absolute -bottom-2 -right-2 p-1.5 bg-amber-500 text-white rounded-full shadow">
                <Crown className="h-4 w-4" />
              </div>
            </div>
            <h3 className="mt-3 text-lg font-extrabold text-slate-900 dark:text-white line-clamp-1">
              {top1.name} {top1.residentId === currentResidentId && '(You)'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium line-clamp-1">
              {top1.society}
            </p>
            <div className="mt-3 w-full py-2.5 bg-amber-100/60 dark:bg-amber-950/40 rounded-xl border border-amber-300 dark:border-amber-800/80">
              <span className="text-xl font-extrabold text-amber-700 dark:text-amber-300 font-mono">
                {top1.points} pts
              </span>
              <p className="text-[11px] text-amber-800/70 dark:text-amber-400/90 font-semibold">
                {top1.totalKg} kg Recycled · 🔥 {top1.weeklyStreak} Wks
              </p>
            </div>
          </div>
        )}

        {/* 3rd Place: Bronze */}
        {top3 && (
          <div className="order-3 relative p-6 bg-gradient-to-b from-amber-50/30 to-white dark:from-amber-950/20 dark:via-slate-900 dark:to-slate-900 border-2 border-amber-600/30 dark:border-amber-700/50 rounded-3xl shadow-md text-center flex flex-col items-center">
            <div className="absolute -top-4 px-3 py-1 bg-amber-700 text-white rounded-full text-xs font-extrabold shadow flex items-center gap-1">
              <Medal className="h-3.5 w-3.5 text-amber-200" />
              <span>🥉 3rd Position · Bronze</span>
            </div>
            <img
              src={
                top3.avatarUrl ||
                'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80'
              }
              alt={top3.name}
              className="w-16 h-16 rounded-2xl object-cover ring-4 ring-amber-600/30 dark:ring-amber-700/50 mt-2 shadow-sm"
            />
            <h3 className="mt-3 text-base font-bold text-slate-900 dark:text-white line-clamp-1">
              {top3.name} {top3.residentId === currentResidentId && '(You)'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
              {top3.society}
            </p>
            <div className="mt-3 w-full py-2 bg-slate-50 dark:bg-slate-800/90 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-lg font-extrabold text-amber-800 dark:text-amber-400 font-mono">
                {top3.points} pts
              </span>
              <p className="text-[11px] text-slate-400">{top3.totalKg} kg Recycled</p>
            </div>
          </div>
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
            <option value="all">All Societies & Blocks</option>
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
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Society Standings ({filteredEntries.length} Contenders)
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-400">
            Auto-synced with verified recycling logs
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 text-center w-16">Rank</th>
                <th className="py-3 px-4">Resident</th>
                <th className="py-3 px-4">Society / Flat</th>
                <th className="py-3 px-4 text-center">Waste Recycled</th>
                <th className="py-3 px-4 text-center">Streak</th>
                <th className="py-3 px-4 text-right">Points ({period})</th>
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
                    className={`transition-colors ${
                      isCurrent
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 font-semibold'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {/* Rank Badge */}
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

                    {/* Resident Info */}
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
                          <div className="flex items-center gap-1 mt-0.5">
                            {entry.badges.slice(0, 2).map((badge, idx) => (
                              <span
                                key={idx}
                                className="text-[9px] px-1.5 py-0.5 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded font-medium"
                              >
                                {badge}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Society & Flat */}
                    <td className="py-3.5 px-4">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {entry.society}
                      </p>
                      <p className="text-[11px] text-slate-400">{entry.flatNumber}</p>
                    </td>

                    {/* Total Waste Recycled */}
                    <td className="py-3.5 px-4 text-center">
                      <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                        {entry.totalKg} kg
                      </span>
                    </td>

                    {/* Clean Streak */}
                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                        <Flame className="h-3.5 w-3.5" />
                        {entry.weeklyStreak} wks
                      </span>
                    </td>

                    {/* Points */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 dark:bg-emerald-950/50 rounded-xl border border-emerald-200 dark:border-emerald-800/60">
                        <Star className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 fill-emerald-500" />
                        <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 font-mono">
                          {entry.points}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
