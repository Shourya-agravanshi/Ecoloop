import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  History,
  RefreshCw,
  Save,
  Scale,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type {
  PointsTransactionRecord,
  ResidentProfile,
  ScoringConfig,
} from '../types';

interface AdminScoringManagementProps {
  residents: ResidentProfile[];
  scoringConfig: ScoringConfig;
  pointsTransactions: PointsTransactionRecord[];
  onShowToast: (msg: string) => void;
  onSaveScoringConfig: (
    updates: Partial<ScoringConfig>
  ) => Promise<{ success: boolean; scoringConfig?: ScoringConfig; error?: string }>;
  onAdjustPoints: (params: {
    residentId: string;
    pointsDelta: number;
    reason: string;
  }) => Promise<{ success: boolean; error?: string }>;
  onRecalculateAudit: (params: {
    residentId?: string;
    reason: string;
  }) => Promise<{ success: boolean; adjustedCount?: number; error?: string }>;
}

export const AdminScoringManagement: React.FC<AdminScoringManagementProps> = ({
  residents,
  scoringConfig,
  pointsTransactions,
  onShowToast,
  onSaveScoringConfig,
  onAdjustPoints,
  onRecalculateAudit,
}) => {
  const [pointsPerKg, setPointsPerKg] = useState(String(scoringConfig.pointsPerKg));
  const [pointsPerBag, setPointsPerBag] = useState(String(scoringConfig.pointsPerVerifiedBag));
  const [highPurityMinPct, setHighPurityMinPct] = useState(String(scoringConfig.highPurityMinPct));
  const [highPurityPctBonus, setHighPurityPctBonus] = useState(
    String(Math.round(scoringConfig.highPurityBonusMultiplier * 100))
  );
  const [mediumPurityMinPct, setMediumPurityMinPct] = useState(
    String(scoringConfig.mediumPurityMinPct)
  );
  const [mediumPurityPctBonus, setMediumPurityPctBonus] = useState(
    String(Math.round(scoringConfig.mediumPurityBonusMultiplier * 100))
  );
  const [streak5Bonus, setStreak5Bonus] = useState(String(scoringConfig.streak5BonusPoints));
  const [streak10Bonus, setStreak10Bonus] = useState(String(scoringConfig.streak10BonusPoints));
  const [enableWeight, setEnableWeight] = useState(scoringConfig.enableWeightPoints);
  const [enableBag, setEnableBag] = useState(scoringConfig.enableBagPoints);
  const [enablePurity, setEnablePurity] = useState(scoringConfig.enablePurityBonus);
  const [enableConsistency, setEnableConsistency] = useState(scoringConfig.enableConsistencyBonus);
  const [savingRule, setSavingRule] = useState(false);

  // Audited Adjustment state
  const [adjResidentId, setAdjResidentId] = useState(residents[0]?.id || 'RES-1042');
  const [adjDelta, setAdjDelta] = useState('');
  const [adjReason, setAdjReason] = useState('');
  const [submittingAdj, setSubmittingAdj] = useState(false);

  // Audited Historical Recalculation state
  const [recalcTarget, setRecalcTarget] = useState<string>('ALL');
  const [recalcReason, setRecalcReason] = useState('');
  const [submittingRecalc, setSubmittingRecalc] = useState(false);

  useEffect(() => {
    setPointsPerKg(String(scoringConfig.pointsPerKg));
    setPointsPerBag(String(scoringConfig.pointsPerVerifiedBag));
    setHighPurityMinPct(String(scoringConfig.highPurityMinPct));
    setHighPurityPctBonus(String(Math.round(scoringConfig.highPurityBonusMultiplier * 100)));
    setMediumPurityMinPct(String(scoringConfig.mediumPurityMinPct));
    setMediumPurityPctBonus(String(Math.round(scoringConfig.mediumPurityBonusMultiplier * 100)));
    setStreak5Bonus(String(scoringConfig.streak5BonusPoints));
    setStreak10Bonus(String(scoringConfig.streak10BonusPoints));
    setEnableWeight(scoringConfig.enableWeightPoints);
    setEnableBag(scoringConfig.enableBagPoints);
    setEnablePurity(scoringConfig.enablePurityBonus);
    setEnableConsistency(scoringConfig.enableConsistencyBonus);
  }, [scoringConfig]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRule) return;
    setSavingRule(true);
    try {
      const res = await onSaveScoringConfig({
        pointsPerKg: Number(pointsPerKg),
        pointsPerVerifiedBag: Number(pointsPerBag),
        highPurityMinPct: Number(highPurityMinPct),
        highPurityBonusMultiplier: Number(highPurityPctBonus) / 100,
        mediumPurityMinPct: Number(mediumPurityMinPct),
        mediumPurityBonusMultiplier: Number(mediumPurityPctBonus) / 100,
        streak5BonusPoints: Number(streak5Bonus),
        streak10BonusPoints: Number(streak10Bonus),
        enableWeightPoints: enableWeight,
        enableBagPoints: enableBag,
        enablePurityBonus: enablePurity,
        enableConsistencyBonus: enableConsistency,
      });
      if (res.success) {
        onShowToast(
          `Leaderboard scoring rules saved (v${res.scoringConfig?.version}). Historical transactions remain preserved.`
        );
      } else {
        onShowToast(`⚠️ ${res.error || 'Failed to update scoring rules.'}`);
      }
    } finally {
      setSavingRule(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const delta = Number(adjDelta);
    if (!Number.isFinite(delta) || delta === 0 || !adjReason.trim() || submittingAdj) return;
    setSubmittingAdj(true);
    try {
      const res = await onAdjustPoints({
        residentId: adjResidentId,
        pointsDelta: delta,
        reason: adjReason.trim(),
      });
      if (res.success) {
        setAdjDelta('');
        setAdjReason('');
        onShowToast(`Audited points adjustment (${delta >= 0 ? '+' : ''}${delta} pts) recorded.`);
      } else {
        onShowToast(`⚠️ ${res.error || 'Failed to record points adjustment.'}`);
      }
    } finally {
      setSubmittingAdj(false);
    }
  };

  const handleRecalculateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recalcReason.trim() || submittingRecalc) return;
    setSubmittingRecalc(true);
    try {
      const res = await onRecalculateAudit({
        residentId: recalcTarget === 'ALL' ? undefined : recalcTarget,
        reason: recalcReason.trim(),
      });
      if (res.success) {
        setRecalcReason('');
        onShowToast(
          `Audited recalculation completed (${res.adjustedCount ?? 0} bag score delta(s) logged).`
        );
      } else {
        onShowToast(`⚠️ ${res.error || 'Recalculation failed.'}`);
      }
    } finally {
      setSubmittingRecalc(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Scoring Rules Configuration Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Settings className="h-5 w-5 text-emerald-600" />
              <span>Leaderboard Scoring Formula Configuration (Active Rule v{scoringConfig.version})</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Updates create rule v{scoringConfig.version + 1} for future verified bags without silently altering historical points transactions.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1 text-xs font-mono font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            Server-Enforced Formula
          </span>
        </div>

        <form onSubmit={handleSaveConfig} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 text-xs">
            {/* Weight Points */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-white">1. Weight Points</span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableWeight}
                    onChange={(e) => setEnableWeight(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span className="text-[11px] font-semibold">Enabled</span>
                </label>
              </div>
              <label className="block">
                <span className="text-[11px] text-slate-500">Points per accepted kg</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={pointsPerKg}
                  onChange={(e) => setPointsPerKg(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
            </div>

            {/* Bag Participation Points */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-white">2. Bag Participation</span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableBag}
                    onChange={(e) => setEnableBag(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span className="text-[11px] font-semibold">Enabled</span>
                </label>
              </div>
              <label className="block">
                <span className="text-[11px] text-slate-500">Points per verified bag</span>
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={pointsPerBag}
                  onChange={(e) => setPointsPerBag(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </label>
            </div>

            {/* Purity Bonus */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-white">3. Purity Bonus</span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enablePurity}
                    onChange={(e) => setEnablePurity(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span className="text-[11px] font-semibold">Enabled</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="block">
                  <span className="text-[10px] text-slate-500">High Min %</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={highPurityMinPct}
                    onChange={(e) => setHighPurityMinPct(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-slate-500">High Bonus %</span>
                  <input
                    type="number"
                    min="0"
                    value={highPurityPctBonus}
                    onChange={(e) => setHighPurityPctBonus(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-slate-500">Mid Min %</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={mediumPurityMinPct}
                    onChange={(e) => setMediumPurityMinPct(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-slate-500">Mid Bonus %</span>
                  <input
                    type="number"
                    min="0"
                    value={mediumPurityPctBonus}
                    onChange={(e) => setMediumPurityPctBonus(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
              </div>
            </div>

            {/* Consistency Streak Bonus */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800 dark:text-white">4. Streak Bonus</span>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enableConsistency}
                    onChange={(e) => setEnableConsistency(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span className="text-[11px] font-semibold">Enabled</span>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="block">
                  <span className="text-[10px] text-slate-500">5 Clean Bags (pts)</span>
                  <input
                    type="number"
                    min="0"
                    value={streak5Bonus}
                    onChange={(e) => setStreak5Bonus(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-slate-500">10 Clean Bags (pts)</span>
                  <input
                    type="number"
                    min="0"
                    value={streak10Bonus}
                    onChange={(e) => setStreak10Bonus(e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingRule}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2E7D32] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{savingRule ? 'Saving Rule…' : `Save Scoring Rules (Publish v${scoringConfig.version + 1})`}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Audited Adjustments & Recalculation Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Manual Audited Score Correction */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Scale className="h-4 w-4 text-emerald-600" />
            <span>Audited Points Adjustment</span>
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Correct erroneous resident scores with a mandatory audit trail—never alters past verified bag records silently.
          </p>
          <form onSubmit={handleAdjustSubmit} className="mt-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="font-bold text-slate-700 dark:text-slate-300">Resident</span>
                <select
                  value={adjResidentId}
                  onChange={(e) => setAdjResidentId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {residents.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.id})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="font-bold text-slate-700 dark:text-slate-300">Points Delta (+/-)</span>
                <input
                  type="number"
                  step="1"
                  required
                  placeholder="e.g. +20 or -15"
                  value={adjDelta}
                  onChange={(e) => setAdjDelta(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </label>
            </div>
            <label className="block">
              <span className="font-bold text-slate-700 dark:text-slate-300">Audit Reason (Required)</span>
              <input
                type="text"
                required
                placeholder="e.g. Manual scale recheck adjustment for Ticket #412"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </label>
            <button
              type="submit"
              disabled={submittingAdj}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {submittingAdj ? 'Recording…' : 'Record Audited Adjustment'}
            </button>
          </form>
        </section>

        {/* Audited Historical Recalculation */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-amber-600" />
            <span>Audited Rule v{scoringConfig.version} Recalculation</span>
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Explicitly align historical bag scores to rule v{scoringConfig.version} by logging audited delta entries (preserves all prior records).
          </p>
          <form onSubmit={handleRecalculateSubmit} className="mt-4 space-y-3 text-xs">
            <label className="block">
              <span className="font-bold text-slate-700 dark:text-slate-300">Target Scope</span>
              <select
                value={recalcTarget}
                onChange={(e) => setRecalcTarget(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ALL">All Residents (Ward-Wide Audit)</option>
                {residents.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.id})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="font-bold text-slate-700 dark:text-slate-300">Recalculation Reason (Required)</span>
              <input
                type="text"
                required
                placeholder="e.g. Apply Q4 bonus adjustment retroactively per ward resolution"
                value={recalcReason}
                onChange={(e) => setRecalcReason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </label>
            <button
              type="submit"
              disabled={submittingRecalc}
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
            >
              {submittingRecalc ? 'Recalculating…' : `Run Audited Recalculation (v${scoringConfig.version})`}
            </button>
          </form>
        </section>
      </div>

      {/* Points Transaction Audit Ledger */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="h-4 w-4 text-emerald-600" />
              <span>Immutable Points Transaction Audit Ledger ({pointsTransactions.length})</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Every point credit, reverification delta, reversal, and manual adjustment is stamped with its scoring rule version.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" /> Verified Audit Trail
          </span>
        </div>

        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2 pr-3">Tx ID &amp; Time</th>
                <th className="px-3 py-2">Resident / Bag</th>
                <th className="px-3 py-2">Type &amp; Rule Ver</th>
                <th className="px-3 py-2">Components (Wt / Bag / Purity / Streak / Adj)</th>
                <th className="px-3 py-2">Actor &amp; Reason</th>
                <th className="py-2 pl-3 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pointsTransactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-mono">
                    <div className="font-bold text-slate-900 dark:text-white">{tx.id}</div>
                    <div className="text-[10px] text-slate-400">
                      {new Date(tx.timestamp).toLocaleDateString('en-IN')}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    <div className="font-bold text-slate-800 dark:text-slate-200">{tx.residentId}</div>
                    {tx.bagId && <div className="text-[10px] text-slate-400">{tx.bagId}</div>}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {tx.type.replace(/_/g, ' ')}
                    </span>
                    <span className="ml-1.5 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                      v{tx.scoringConfigVersion}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {tx.weightPoints} / {tx.bagPoints} / {tx.purityBonusPoints} / {tx.consistencyBonusPoints} / {tx.adjustmentPoints}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">[{tx.actorRole}] {tx.actorId}</span>
                    <span className="block text-[11px] text-slate-400 max-w-[240px] truncate" title={tx.reason}>
                      {tx.reason}
                    </span>
                  </td>
                  <td
                    className={`py-2.5 pl-3 text-right font-mono font-extrabold ${
                      tx.totalPoints < 0 ? 'text-rose-600' : 'text-[#2E7D32] dark:text-emerald-400'
                    }`}
                  >
                    {tx.totalPoints >= 0 ? `+${tx.totalPoints}` : tx.totalPoints}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
