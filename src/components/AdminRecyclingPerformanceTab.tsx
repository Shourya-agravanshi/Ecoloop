import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  IndianRupee,
  Package,
  Save,
  Scale,
  Settings,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  BagSubmissionStatus,
  PayoutRecord,
  RecyclingBagRecord,
  RecyclingRewardConfig,
  ResidentProfile,
  WasteMaterialCategory,
} from '../types';
import {
  calculateBagPurity,
  classifyPurity,
  computeResidentPerformance,
  DEFAULT_CLASSIFICATION_RULES,
  DEFAULT_PAYOUT_BANDS,
  WASTE_CATEGORIES,
  WASTE_CATEGORY_LABELS,
} from '../utils/recyclingPerformance';

interface AdminRecyclingPerformanceTabProps {
  residents: ResidentProfile[];
  bags: RecyclingBagRecord[];
  payouts: PayoutRecord[];
  rewardConfig: RecyclingRewardConfig;
  privacyMaskEnabled: boolean;
  onShowToast: (msg: string) => void;
  onSaveRewardConfig: (
    updates: Partial<RecyclingRewardConfig>
  ) => Promise<{ success: boolean; error?: string }>;
  onAuditBag: (
    bagId: string,
    params: {
      measuredWeightKg?: number;
      acceptedWeightKg?: number;
      rejectedWeightKg?: number;
      wasteCategory?: WasteMaterialCategory;
      notes?: string;
      rejectBag?: boolean;
    }
  ) => Promise<{ success: boolean; bag?: RecyclingBagRecord; error?: string }>;
}

export const AdminRecyclingPerformanceTab: React.FC<AdminRecyclingPerformanceTabProps> = ({
  residents,
  bags,
  payouts,
  rewardConfig,
  privacyMaskEnabled,
  onShowToast,
  onSaveRewardConfig,
  onAuditBag,
}) => {
  // Configurable Form State synced with rewardConfig
  const [greenBagRate, setGreenBagRate] = useState(String(rewardConfig.greenBagRateInrPerKg ?? 3));
  const [blueBagRate, setBlueBagRate] = useState(String(rewardConfig.blueBagRateInrPerKg ?? 12));
  const [cleanThresholdPct, setCleanThresholdPct] = useState(String(rewardConfig.cleanThresholdPct));
  const [excellentThresholdPct, setExcellentThresholdPct] = useState(
    String(rewardConfig.excellentThresholdPct)
  );
  const [goodThresholdPct, setGoodThresholdPct] = useState(String(rewardConfig.goodThresholdPct));
  const [averageThresholdPct, setAverageThresholdPct] = useState(
    String(rewardConfig.averageThresholdPct)
  );
  const [eligibilityMinPct, setEligibilityMinPct] = useState(
    String(rewardConfig.rewardEligibilityMinPurityPct)
  );
  const [fullMinPct, setFullMinPct] = useState(
    String(rewardConfig.payoutBands?.fullMinPct ?? DEFAULT_PAYOUT_BANDS.fullMinPct)
  );
  const [fullMultiplier, setFullMultiplier] = useState(
    String(rewardConfig.payoutBands?.fullMultiplier ?? DEFAULT_PAYOUT_BANDS.fullMultiplier)
  );
  const [reducedMinPct, setReducedMinPct] = useState(
    String(rewardConfig.payoutBands?.reducedMinPct ?? DEFAULT_PAYOUT_BANDS.reducedMinPct)
  );
  const [reducedMultiplier, setReducedMultiplier] = useState(
    String(rewardConfig.payoutBands?.reducedMultiplier ?? DEFAULT_PAYOUT_BANDS.reducedMultiplier)
  );
  const [lowMinPct, setLowMinPct] = useState(
    String(rewardConfig.payoutBands?.lowMinPct ?? DEFAULT_PAYOUT_BANDS.lowMinPct)
  );
  const [lowMultiplier, setLowMultiplier] = useState(
    String(rewardConfig.payoutBands?.lowMultiplier ?? DEFAULT_PAYOUT_BANDS.lowMultiplier)
  );
  const [greenRulesText, setGreenRulesText] = useState(
    (rewardConfig.classificationRules?.greenAllowed || DEFAULT_CLASSIFICATION_RULES.greenAllowed).join(', ')
  );
  const [blueRulesText, setBlueRulesText] = useState(
    (rewardConfig.classificationRules?.blueAllowed || DEFAULT_CLASSIFICATION_RULES.blueAllowed).join(', ')
  );
  const [savingConfig, setSavingConfig] = useState(false);

  // Sync inputs when backend rewardConfig updates
  useEffect(() => {
    setGreenBagRate(String(rewardConfig.greenBagRateInrPerKg ?? 3));
    setBlueBagRate(String(rewardConfig.blueBagRateInrPerKg ?? 12));
    setCleanThresholdPct(String(rewardConfig.cleanThresholdPct));
    setExcellentThresholdPct(String(rewardConfig.excellentThresholdPct));
    setGoodThresholdPct(String(rewardConfig.goodThresholdPct));
    setAverageThresholdPct(String(rewardConfig.averageThresholdPct));
    setEligibilityMinPct(String(rewardConfig.rewardEligibilityMinPurityPct));
    setFullMinPct(String(rewardConfig.payoutBands?.fullMinPct ?? DEFAULT_PAYOUT_BANDS.fullMinPct));
    setFullMultiplier(String(rewardConfig.payoutBands?.fullMultiplier ?? DEFAULT_PAYOUT_BANDS.fullMultiplier));
    setReducedMinPct(String(rewardConfig.payoutBands?.reducedMinPct ?? DEFAULT_PAYOUT_BANDS.reducedMinPct));
    setReducedMultiplier(
      String(rewardConfig.payoutBands?.reducedMultiplier ?? DEFAULT_PAYOUT_BANDS.reducedMultiplier)
    );
    setLowMinPct(String(rewardConfig.payoutBands?.lowMinPct ?? DEFAULT_PAYOUT_BANDS.lowMinPct));
    setLowMultiplier(String(rewardConfig.payoutBands?.lowMultiplier ?? DEFAULT_PAYOUT_BANDS.lowMultiplier));
    setGreenRulesText(
      (rewardConfig.classificationRules?.greenAllowed || DEFAULT_CLASSIFICATION_RULES.greenAllowed).join(', ')
    );
    setBlueRulesText(
      (rewardConfig.classificationRules?.blueAllowed || DEFAULT_CLASSIFICATION_RULES.blueAllowed).join(', ')
    );
  }, [rewardConfig]);

  // Bag Audit Filter & Modal
  const [bagFilter, setBagFilter] = useState<'all' | BagSubmissionStatus>('all');
  const [auditBag, setAuditBag] = useState<RecyclingBagRecord | null>(null);
  const [auditCategory, setAuditCategory] = useState<WasteMaterialCategory>('plastic');
  const [auditMeasured, setAuditMeasured] = useState('');
  const [auditAccepted, setAuditAccepted] = useState('');
  const [auditRejected, setAuditRejected] = useState('');
  const [auditNotes, setAuditNotes] = useState('');
  const [auditingSave, setAuditingSave] = useState(false);

  const handleSaveConfigSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingConfig) return;
    setSavingConfig(true);
    try {
      const parseRuleList = (raw: string) =>
        raw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

      const res = await onSaveRewardConfig({
        greenBagRateInrPerKg: Number(greenBagRate),
        blueBagRateInrPerKg: Number(blueBagRate),
        cleanThresholdPct: Number(cleanThresholdPct),
        excellentThresholdPct: Number(excellentThresholdPct),
        goodThresholdPct: Number(goodThresholdPct),
        averageThresholdPct: Number(averageThresholdPct),
        rewardEligibilityMinPurityPct: Number(eligibilityMinPct),
        payoutBands: {
          fullMinPct: Number(fullMinPct),
          fullMultiplier: Number(fullMultiplier),
          reducedMinPct: Number(reducedMinPct),
          reducedMultiplier: Number(reducedMultiplier),
          lowMinPct: Number(lowMinPct),
          lowMultiplier: Number(lowMultiplier),
        },
        classificationRules: {
          greenAllowed: parseRuleList(greenRulesText),
          blueAllowed: parseRuleList(blueRulesText),
        },
      });
      if (res.success) {
        onShowToast('Purity thresholds & recycling reward structure updated and synced across devices.');
      } else {
        onShowToast(`⚠️ ${res.error || 'Failed to update reward settings.'}`);
      }
    } finally {
      setSavingConfig(false);
    }
  };

  const openAuditModal = (bag: RecyclingBagRecord) => {
    const m = bag.measuredWeightKg ?? bag.submittedWeightKg;
    const a = bag.acceptedWeightKg ?? m;
    const r = bag.rejectedWeightKg ?? Math.max(0, Number((m - a).toFixed(2)));
    setAuditBag(bag);
    setAuditCategory(bag.wasteCategory);
    setAuditMeasured(String(m));
    setAuditAccepted(String(a));
    setAuditRejected(String(r));
    setAuditNotes(bag.verificationNotes || '');
  };

  const handleAuditConfirm = async (rejectBag = false) => {
    if (!auditBag || auditingSave) return;
    setAuditingSave(true);
    try {
      const m = Number(auditMeasured);
      const a = Number(auditAccepted);
      const r = Number(auditRejected);
      const res = await onAuditBag(auditBag.id, {
        measuredWeightKg: rejectBag ? 0 : m,
        acceptedWeightKg: rejectBag ? 0 : a,
        rejectedWeightKg: rejectBag ? m || auditBag.submittedWeightKg : r,
        wasteCategory: auditCategory,
        notes: auditNotes.trim() || undefined,
        rejectBag,
      });
      if (res.success && res.bag) {
        setAuditBag(null);
        onShowToast(
          rejectBag
            ? `Bag ${res.bag.id} rejected & any previous reward clawed back cleanly.`
            : `Bag ${res.bag.id} reverified (${res.bag.purityPct?.toFixed(1)}% purity) & ledger delta applied.`
        );
      } else {
        onShowToast(`⚠️ ${res.error || 'Bag audit failed.'}`);
      }
    } finally {
      setAuditingSave(false);
    }
  };

  // Compute Resident Performance Rows
  const residentPerfRows = residents.map((res) => {
    const resBags = bags.filter((b) => b.residentId === res.id);
    const resPayouts = payouts.filter((p) => p.residentId === res.id);
    const perf = computeResidentPerformance({
      bags: resBags,
      config: rewardConfig,
      resident: res,
      payouts: resPayouts,
    });
    return { res, perf };
  });

  // Society Aggregates
  const verifiedBags = bags.filter((b) => b.status === 'verified');
  const pendingBags = bags.filter((b) => b.status === 'pending');
  const societyAcceptedKg = verifiedBags.reduce((s, b) => s + (b.acceptedWeightKg || 0), 0);
  const societyMeasuredKg = verifiedBags.reduce((s, b) => s + (b.measuredWeightKg || 0), 0);
  const societyAvgPurity =
    societyMeasuredKg > 0 ? Number(((societyAcceptedKg / societyMeasuredKg) * 100).toFixed(1)) : 0;
  const totalRewardsPaid = verifiedBags.reduce((s, b) => s + (b.rewardCreditedAmount || 0), 0);

  const filteredBags = bags
    .filter((b) => (bagFilter === 'all' ? true : b.status === bagFilter))
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

  return (
    <div className="space-y-6">
      {/* Society KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Bags Tracked</span>
            <Package className="h-4 w-4 text-[#2E7D32]" />
          </div>
          <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {bags.length} bags
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {verifiedBags.length} verified · {pendingBags.length} pending verification
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Society Weight-Based Avg Purity</span>
            <Award className="h-4 w-4 text-[#1565C0]" />
          </div>
          <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {societyAvgPurity.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Clean bag threshold: ≥{rewardConfig.cleanThresholdPct}%
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Verified Accepted Weight</span>
            <Scale className="h-4 w-4 text-[#2E7D32]" />
          </div>
          <p className="font-mono-num mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {societyAcceptedKg.toFixed(2)} kg
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Out of {societyMeasuredKg.toFixed(2)} kg verified bag weight
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Recycling Rewards Credited</span>
            <IndianRupee className="h-4 w-4 text-[#2E7D32]" />
          </div>
          <p className="font-mono-num mt-2 text-2xl font-bold text-[#2E7D32] dark:text-emerald-400">
            ₹{totalRewardsPaid.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Green: ₹{rewardConfig.greenBagRateInrPerKg ?? 3}/kg · Blue: ₹{rewardConfig.blueBagRateInrPerKg ?? 12}/kg
          </p>
        </div>
      </div>

      {/* Admin Configurable Purity Thresholds & Reward Structure */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Settings className="h-5 w-5 text-[#2E7D32] dark:text-emerald-400" />
              <span>Configure Purity Thresholds &amp; Bag Color Rates</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Payouts calculate uniformly from Total Measured kg × Green/Blue bag rate × Purity Band Multiplier (no double penalization).
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveConfigSubmit} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Thresholds */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Purity Thresholds (%)
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">Clean Streak Min %</span>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={cleanThresholdPct}
                    onChange={(e) => setCleanThresholdPct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">Eligibility Min %</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={eligibilityMinPct}
                    onChange={(e) => setEligibilityMinPct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">Excellent / Full Pay Min %</span>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={excellentThresholdPct}
                    onChange={(e) => setExcellentThresholdPct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">Good Min %</span>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={goodThresholdPct}
                    onChange={(e) => setGoodThresholdPct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block col-span-2">
                  <span className="text-[11px] font-semibold text-slate-500">Average Min % (Below = Poor)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={averageThresholdPct}
                    onChange={(e) => setAverageThresholdPct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
              </div>
            </div>

            {/* Green vs Blue Bag Color Rates */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Standard Bag Payout Rates (₹ / Accepted kg)
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                <label className="block rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                    Green Bag Rate (Wet / Organic · ₹/kg)
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={greenBagRate}
                    onChange={(e) => setGreenBagRate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 font-mono text-sm font-bold dark:border-emerald-800 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block rounded-lg border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900/50 dark:bg-blue-950/30">
                  <span className="text-[11px] font-bold text-blue-800 dark:text-blue-300">
                    Blue Bag Rate (Dry / Recyclable · ₹/kg)
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={blueBagRate}
                    onChange={(e) => setBlueBagRate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 font-mono text-sm font-bold dark:border-blue-800 dark:bg-slate-900 dark:text-white"
                  />
                </label>
              </div>
              <div className="rounded-lg bg-white/80 p-3 text-[11px] text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                <span className="font-bold">Quality Multipliers:</span> ≥{fullMinPct}% = <strong>{fullMultiplier}× Full Pay</strong> · {reducedMinPct}–{Number(fullMinPct) - 1}% = <strong>{reducedMultiplier}× Reduced Pay</strong> · {lowMinPct}–{Number(reducedMinPct) - 1}% = <strong>{lowMultiplier}× Low</strong> · &lt;{lowMinPct}% = <strong>0×</strong>
              </div>
            </div>
          </div>

          {/* Configurable Payout Bands & Bag Classification Rules */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Payout Bands &amp; Multipliers
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">Full Pay Min %</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={fullMinPct}
                    onChange={(e) => setFullMinPct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">Full Multiplier (×)</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={fullMultiplier}
                    onChange={(e) => setFullMultiplier(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">Reduced Pay Min %</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={reducedMinPct}
                    onChange={(e) => setReducedMinPct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">Reduced Multiplier (×)</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={reducedMultiplier}
                    onChange={(e) => setReducedMultiplier(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">Low Pay Min %</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={lowMinPct}
                    onChange={(e) => setLowMinPct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">Low Multiplier (×)</span>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    value={lowMultiplier}
                    onChange={(e) => setLowMultiplier(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/40">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                AI Segregation Classification Rules (Comma-Separated)
              </h3>
              <label className="block text-xs">
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  Green Bag Accepted Biodegradable Items
                </span>
                <textarea
                  rows={2}
                  value={greenRulesText}
                  onChange={(e) => setGreenRulesText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-emerald-200 bg-white p-2 text-xs dark:border-emerald-900/60 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="block text-xs">
                <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300">
                  Blue Bag Accepted Dry Recyclables
                </span>
                <textarea
                  rows={2}
                  value={blueRulesText}
                  onChange={(e) => setBlueRulesText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-blue-200 bg-white p-2 text-xs dark:border-blue-900/60 dark:bg-slate-900 dark:text-white"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingConfig}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2E7D32] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{savingConfig ? 'Saving & Syncing…' : 'Save Reward & Threshold Config'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Per-Resident Performance Overview Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Users className="h-5 w-5 text-[#2E7D32] dark:text-emerald-400" />
          <span>Resident Recycling Performance &amp; Streak Summary ({residentPerfRows.length})</span>
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Weight-based purity %, streaks, accepted weights &amp; live wallet balances per resident
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-3">Resident</th>
                <th className="px-3 py-2.5 text-right">Verified / Sub Bags</th>
                <th className="px-3 py-2.5 text-right">Weight Avg Purity</th>
                <th className="px-3 py-2.5 text-right">Clean Streak (Best)</th>
                <th className="px-3 py-2.5 text-right">Accepted Weight</th>
                <th className="px-3 py-2.5 text-right">Recycling Earned</th>
                <th className="py-2.5 pl-3 text-right">Wallet Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {residentPerfRows.map(({ res, perf }) => (
                <tr key={res.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-3">
                    <p className="font-bold text-slate-900 dark:text-white">
                      {privacyMaskEnabled ? `${res.name.split(' ')[0]} •••` : res.name}{' '}
                      <span className="font-mono text-[10px] text-slate-400">({res.id})</span>
                    </p>
                    <p className="text-[11px] text-slate-500">{res.ward}</p>
                  </td>
                  <td className="font-mono-num px-3 py-3 text-right text-slate-700 dark:text-slate-300">
                    {perf.totalBagsVerified} / {perf.totalBagsSubmitted}
                  </td>
                  <td className="font-mono-num px-3 py-3 text-right font-bold text-slate-900 dark:text-white">
                    {perf.overallAveragePurityPct.toFixed(1)}%
                  </td>
                  <td className="font-mono-num px-3 py-3 text-right">
                    <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                      <Flame className="h-3.5 w-3.5" />
                      {perf.currentCleanStreak} ({perf.longestCleanStreak})
                    </span>
                  </td>
                  <td className="font-mono-num px-3 py-3 text-right text-slate-700 dark:text-slate-300">
                    {perf.totalAcceptedWeightKg.toFixed(2)} kg
                  </td>
                  <td className="font-mono-num px-3 py-3 text-right font-bold text-[#2E7D32] dark:text-emerald-400">
                    ₹{perf.lifetimeEarningsInr.toFixed(2)}
                  </td>
                  <td className="font-mono-num py-3 pl-3 text-right font-bold text-slate-900 dark:text-white">
                    ₹{res.walletBalance.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recycling Bag Audit & Reverification Ledger */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              All Recycling Bags Audit &amp; Reverification ({filteredBags.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Correct weights/categories or reject fraudulent bags—wallet ledger automatically applies delta adjustments with zero duplicate credits.
            </p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800">
            {(['all', 'pending', 'verified', 'rejected'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setBagFilter(st)}
                className={`rounded-lg px-2.5 py-1 capitalize transition ${
                  bagFilter === st
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-3">Bag ID &amp; Resident</th>
                <th className="px-3 py-2.5">Material</th>
                <th className="px-3 py-2.5 text-right">Accepted / Total kg</th>
                <th className="px-3 py-2.5 text-right">Purity %</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Reward Paid</th>
                <th className="py-2.5 pl-3 text-right">Admin Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredBags.map((bag) => (
                <tr key={bag.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-3">
                    <p className="font-mono font-bold text-slate-900 dark:text-white">{bag.id}</p>
                    <p className="text-[11px] text-slate-500">
                      {bag.residentId} · {new Date(bag.submittedAt).toLocaleDateString('en-IN')}
                    </p>
                  </td>
                  <td className="px-3 py-3 font-semibold text-slate-700 dark:text-slate-300">
                    {WASTE_CATEGORY_LABELS[bag.wasteCategory]} ({bag.bagColor})
                  </td>
                  <td className="font-mono-num px-3 py-3 text-right text-slate-700 dark:text-slate-300">
                    {bag.measuredWeightKg !== undefined
                      ? `${bag.acceptedWeightKg?.toFixed(2)} / ${bag.measuredWeightKg.toFixed(2)} kg`
                      : `Est. ${bag.submittedWeightKg.toFixed(2)} kg`}
                  </td>
                  <td className="font-mono-num px-3 py-3 text-right font-bold text-slate-900 dark:text-white">
                    {typeof bag.purityPct === 'number'
                      ? `${bag.purityPct.toFixed(1)}% (${bag.purityCategory})`
                      : '—'}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${
                        bag.status === 'verified'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : bag.status === 'pending'
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {bag.status === 'verified' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : bag.status === 'pending' ? (
                        <Clock className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                      {bag.status}
                    </span>
                  </td>
                  <td className="font-mono-num px-3 py-3 text-right font-bold text-[#2E7D32] dark:text-emerald-400">
                    ₹{(bag.rewardCreditedAmount || 0).toFixed(2)}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => openAuditModal(bag)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Audit / Reverify
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Admin Audit / Reverification Modal */}
      {auditBag && (() => {
        const m = Number(auditMeasured) || 0;
        const a = Number(auditAccepted) || 0;
        const pPct = m > 0 ? calculateBagPurity(a, m) : 0;
        const pCat = classifyPurity(pPct, rewardConfig);
        return (
          <div className="eco-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
            <div className="eco-modal-panel w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Audit Bag {auditBag.id}
                </h3>
                <button
                  type="button"
                  onClick={() => setAuditBag(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    Waste Material Category
                  </label>
                  <select
                    value={auditCategory}
                    onChange={(e) => setAuditCategory(e.target.value as WasteMaterialCategory)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {WASTE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {WASTE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label className="block text-xs">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Measured (kg)</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0.05"
                      value={auditMeasured}
                      onChange={(e) => setAuditMeasured(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Accepted (kg)</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      value={auditAccepted}
                      onChange={(e) => {
                        setAuditAccepted(e.target.value);
                        const mv = Number(auditMeasured);
                        const av = Number(e.target.value);
                        if (Number.isFinite(mv) && Number.isFinite(av)) {
                          setAuditRejected(String(Math.max(0, Number((mv - av).toFixed(2)))));
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </label>
                  <label className="block text-xs">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">Rejected (kg)</span>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      value={auditRejected}
                      onChange={(e) => setAuditRejected(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </label>
                </div>
                <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/60">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Recalculated Purity: {pPct.toFixed(1)}% ({pCat})
                  </span>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Previously credited: ₹{(auditBag.rewardCreditedAmount || 0).toFixed(2)} · Reverification automatically applies only the reward difference.
                  </p>
                </div>
                <textarea
                  rows={2}
                  value={auditNotes}
                  onChange={(e) => setAuditNotes(e.target.value)}
                  placeholder="Admin audit note..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    disabled={auditingSave}
                    onClick={() => handleAuditConfirm(true)}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100"
                  >
                    Reject Bag
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setAuditBag(null)}
                      className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={auditingSave}
                      onClick={() => handleAuditConfirm(false)}
                      className="rounded-xl bg-[#2E7D32] px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                    >
                      Save Audit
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
