import type {
  BagClassificationRules,
  BagRewardBreakdown,
  PayoutBandConfig,
  PayoutRecord,
  PurityCategory,
  RecyclingBagRecord,
  RecyclingRewardConfig,
  ResidentPerformanceMetrics,
  ResidentProfile,
  WasteMaterialCategory,
} from '../types.js';

export const STREAK_MILESTONES = [3, 5, 10, 25, 50] as const;

export const DEFAULT_PAYOUT_BANDS: PayoutBandConfig = {
  fullMinPct: 90,
  fullMultiplier: 1.0,
  reducedMinPct: 60,
  reducedMultiplier: 0.5,
  lowMinPct: 40,
  lowMultiplier: 0.1,
};

export const DEFAULT_CLASSIFICATION_RULES: BagClassificationRules = {
  greenAllowed: [
    'wet waste',
    'vegetable peels',
    'fruit waste',
    'food scraps',
    'cooked leftovers',
    'tea leaves',
    'coffee grounds',
    'garden organic waste',
  ],
  blueAllowed: [
    'dry waste',
    'plastic',
    'paper',
    'cardboard',
    'metal',
    'glass',
    'pet bottle',
    'tin or aluminium can',
  ],
};

export const WASTE_CATEGORIES: WasteMaterialCategory[] = [
  'plastic',
  'paper',
  'cardboard',
  'glass',
  'metal',
  'other',
];

export const WASTE_CATEGORY_LABELS: Record<WasteMaterialCategory, string> = {
  plastic: 'Plastic',
  paper: 'Paper',
  cardboard: 'Cardboard',
  glass: 'Glass',
  metal: 'Metal',
  other: 'Other Recyclables',
};

export const DEFAULT_REWARD_CONFIG: RecyclingRewardConfig = {
  greenBagRateInrPerKg: 3,
  blueBagRateInrPerKg: 12,
  cleanThresholdPct: 90,
  excellentThresholdPct: 90,
  goodThresholdPct: 75,
  averageThresholdPct: 55,
  rewardEligibilityMinPurityPct: 40,
  payoutBands: { ...DEFAULT_PAYOUT_BANDS },
  classificationRules: {
    greenAllowed: [...DEFAULT_CLASSIFICATION_RULES.greenAllowed],
    blueAllowed: [...DEFAULT_CLASSIFICATION_RULES.blueAllowed],
  },
  perVerifiedBagInr: 0,
  categoryRatesInrPerKg: {
    plastic: 12,
    paper: 12,
    cardboard: 12,
    glass: 12,
    metal: 12,
    other: 3,
  },
  cleanBagBonusInr: 0,
  streakMilestoneBonuses: {
    3: 0,
    5: 0,
    10: 0,
    25: 0,
    50: 0,
  },
  consistencyMonthlyBagsTarget: 4,
  consistencyBonusInr: 0,
};

export function getPurityQualityFactor(
  purityPct: number,
  config: RecyclingRewardConfig
): { factor: number; label: string; bandId: 'full' | 'reduced' | 'low' | 'rejected' } {
  const bands = { ...DEFAULT_PAYOUT_BANDS, ...(config.payoutBands || {}) };
  const fullMin = config.payoutBands?.fullMinPct ?? config.excellentThresholdPct ?? bands.fullMinPct;
  const reducedMin = config.payoutBands?.reducedMinPct ?? bands.reducedMinPct;
  const lowMin =
    config.payoutBands?.lowMinPct ?? config.rewardEligibilityMinPurityPct ?? bands.lowMinPct;

  if (purityPct >= fullMin) {
    return { factor: bands.fullMultiplier, label: `Full Pay (${bands.fullMultiplier}×)`, bandId: 'full' };
  }
  if (purityPct >= reducedMin) {
    return {
      factor: bands.reducedMultiplier,
      label: `Reduced Pay (${bands.reducedMultiplier}×)`,
      bandId: 'reduced',
    };
  }
  if (purityPct >= lowMin) {
    return {
      factor: bands.lowMultiplier,
      label: `Low Pay (${bands.lowMultiplier}×)`,
      bandId: 'low',
    };
  }
  return { factor: 0, label: 'Rejected (0×)', bandId: 'rejected' };
}

export function getBagColorRatePerKg(
  bagColor: 'green' | 'blue',
  config: RecyclingRewardConfig
): number {
  return bagColor === 'green'
    ? config.greenBagRateInrPerKg ?? 3
    : config.blueBagRateInrPerKg ?? 12;
}

export function calculateBagPurity(acceptedWeightKg: number, measuredWeightKg: number): number {
  if (!Number.isFinite(measuredWeightKg) || measuredWeightKg <= 0) return 0;
  const clampedAccepted = Math.max(0, Math.min(measuredWeightKg, acceptedWeightKg));
  return Number(((clampedAccepted / measuredWeightKg) * 100).toFixed(1));
}

export function classifyPurity(purityPct: number, config: RecyclingRewardConfig): PurityCategory {
  if (purityPct >= config.excellentThresholdPct) return 'Excellent';
  if (purityPct >= config.goodThresholdPct) return 'Good';
  if (purityPct >= config.averageThresholdPct) return 'Average';
  return 'Poor';
}

export function calculateBagReward(params: {
  bagColor?: 'green' | 'blue';
  measuredWeightKg?: number;
  acceptedWeightKg: number;
  purityPct: number;
  wasteCategory?: WasteMaterialCategory;
  isCleanBag: boolean;
  newCleanStreak: number;
  alreadyUnlockedMilestones: number[];
  config: RecyclingRewardConfig;
}): { breakdown: BagRewardBreakdown; milestoneUnlocked?: number } {
  const {
    bagColor = 'blue',
    measuredWeightKg,
    acceptedWeightKg,
    purityPct,
    isCleanBag,
    newCleanStreak,
    alreadyUnlockedMilestones,
    config,
  } = params;

  const ratePerKgInr = getBagColorRatePerKg(bagColor, config);
  const { factor: qualityFactor } = getPurityQualityFactor(purityPct, config);

  let milestoneUnlocked: number | undefined;
  if (isCleanBag) {
    for (const m of STREAK_MILESTONES) {
      if (newCleanStreak >= m && !alreadyUnlockedMilestones.includes(m)) {
        milestoneUnlocked = m;
      }
    }
  }

  const rewardableWeightKg = measuredWeightKg !== undefined ? measuredWeightKg : acceptedWeightKg;

  if (qualityFactor <= 0 || rewardableWeightKg <= 0 || acceptedWeightKg <= 0) {
    return {
      breakdown: {
        ratePerKgInr,
        qualityFactor: 0,
        bagRewardInr: 0,
        weightRewardInr: 0,
        purityBonusInr: 0,
        streakBonusInr: 0,
        totalRewardInr: 0,
      },
      milestoneUnlocked,
    };
  }

  // Unified EcoLoop formula: Total Measured Bag Weight × Applicable Bag Rate × Purity Band Multiplier
  const totalRewardInr = Number((rewardableWeightKg * ratePerKgInr * qualityFactor).toFixed(2));

  return {
    breakdown: {
      ratePerKgInr,
      qualityFactor,
      bagRewardInr: 0,
      weightRewardInr: totalRewardInr,
      purityBonusInr: 0,
      streakBonusInr: 0,
      totalRewardInr,
    },
    milestoneUnlocked,
  };
}

export function estimatePendingBagReward(
  bag: RecyclingBagRecord,
  config: RecyclingRewardConfig
): number {
  if (bag.status !== 'pending') return 0;
  const rate = getBagColorRatePerKg(bag.bagColor, config);
  return Number((bag.submittedWeightKg * rate).toFixed(2));
}

function getMonthKey(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '2026-11';
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, 1));
  return dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}

export function computeResidentPerformance(params: {
  bags: RecyclingBagRecord[];
  config: RecyclingRewardConfig;
  resident?: ResidentProfile;
  payouts?: PayoutRecord[];
  savedMilestones?: number[];
  referenceDate?: Date;
}): ResidentPerformanceMetrics {
  const { bags, config, resident, payouts = [], savedMilestones = [], referenceDate } = params;

  // Deduplicate bags strictly by id so reverification never double-counts
  const uniqueMap = new Map<string, RecyclingBagRecord>();
  for (const b of bags) {
    uniqueMap.set(b.id, b);
  }
  const uniqueBags = Array.from(uniqueMap.values());

  const verifiedBags = uniqueBags
    .filter((b) => b.status === 'verified')
    .sort((a, b) =>
      (a.verifiedAt || a.submittedAt).localeCompare(b.verifiedAt || b.submittedAt)
    );
  const rejectedBags = uniqueBags.filter((b) => b.status === 'rejected');
  const pendingBags = uniqueBags.filter((b) => b.status === 'pending');

  // Weight-based average helper
  const calcWeightedAvg = (list: RecyclingBagRecord[]): number => {
    const totalMeasured = list.reduce((s, b) => s + (b.measuredWeightKg ?? 0), 0);
    if (totalMeasured <= 0) return 0;
    const totalAccepted = list.reduce((s, b) => s + (b.acceptedWeightKg ?? 0), 0);
    return Number(((totalAccepted / totalMeasured) * 100).toFixed(1));
  };

  // Reference month & previous month
  const ref = referenceDate || (verifiedBags.length > 0
    ? new Date(verifiedBags[verifiedBags.length - 1].verifiedAt || verifiedBags[verifiedBags.length - 1].submittedAt)
    : new Date());
  const curMonthKey = `${ref.getUTCFullYear()}-${String(ref.getUTCMonth() + 1).padStart(2, '0')}`;
  const prevMonthDate = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - 1, 1));
  const prevMonthKey = `${prevMonthDate.getUTCFullYear()}-${String(prevMonthDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const curYear = ref.getUTCFullYear();

  const currentMonthVerified = verifiedBags.filter(
    (b) => getMonthKey(b.verifiedAt || b.submittedAt) === curMonthKey
  );
  const prevMonthVerified = verifiedBags.filter(
    (b) => getMonthKey(b.verifiedAt || b.submittedAt) === prevMonthKey
  );

  const overallAveragePurityPct = calcWeightedAvg(verifiedBags);
  const monthlyAveragePurityPct =
    currentMonthVerified.length > 0 ? calcWeightedAvg(currentMonthVerified) : overallAveragePurityPct;
  const previousMonthAveragePurityPct =
    prevMonthVerified.length > 0 ? calcWeightedAvg(prevMonthVerified) : monthlyAveragePurityPct;
  const purityDeltaPct = Number((monthlyAveragePurityPct - previousMonthAveragePurityPct).toFixed(1));

  const latestVerified = verifiedBags.length > 0 ? verifiedBags[verifiedBags.length - 1] : undefined;
  const currentBagPurityPct = latestVerified
    ? latestVerified.purityPct ??
      calculateBagPurity(latestVerified.acceptedWeightKg ?? 0, latestVerified.measuredWeightKg ?? 0)
    : 0;

  // Chronological clean bag streak walk (pending & rejected bags never affect streak)
  let currentCleanStreak = 0;
  let longestCleanStreak = 0;
  let totalCleanBags = 0;
  let totalNonCleanBags = 0;
  let lastVerifiedCleanBagDate: string | null = null;
  const unlockedSet = new Set<number>(savedMilestones);

  for (const bag of verifiedBags) {
    const pct =
      bag.purityPct ??
      calculateBagPurity(bag.acceptedWeightKg ?? 0, bag.measuredWeightKg ?? 0);
    const clean = pct >= config.cleanThresholdPct;
    if (clean) {
      totalCleanBags += 1;
      currentCleanStreak += 1;
      if (currentCleanStreak > longestCleanStreak) {
        longestCleanStreak = currentCleanStreak;
      }
      lastVerifiedCleanBagDate = bag.verifiedAt || bag.submittedAt;
      for (const m of STREAK_MILESTONES) {
        if (currentCleanStreak >= m) unlockedSet.add(m);
      }
    } else {
      totalNonCleanBags += 1;
      currentCleanStreak = 0;
    }
  }

  const cleanBagSuccessPct =
    verifiedBags.length > 0
      ? Number(((totalCleanBags / verifiedBags.length) * 100).toFixed(1))
      : 0;

  // Weights & category breakdown (only verified weights contribute to final stats)
  const categoryWeightsKg: Record<WasteMaterialCategory, number> = {
    plastic: 0,
    paper: 0,
    cardboard: 0,
    glass: 0,
    metal: 0,
    other: 0,
  };

  let totalAcceptedWeightKg = 0;
  let totalRejectedWeightKg = 0;
  let monthlyRecycledWeightKg = 0;
  let annualRecycledWeightKg = 0;

  for (const bag of verifiedBags) {
    const acc = Number(bag.acceptedWeightKg ?? 0);
    const rej = Number(bag.rejectedWeightKg ?? 0);
    totalAcceptedWeightKg += acc;
    totalRejectedWeightKg += rej;

    const cat = bag.wasteCategory || 'other';
    categoryWeightsKg[cat] = Number((categoryWeightsKg[cat] + acc).toFixed(1));

    const ts = bag.verifiedAt || bag.submittedAt;
    const d = new Date(ts);
    if (getMonthKey(ts) === curMonthKey) monthlyRecycledWeightKg += acc;
    if (!Number.isNaN(d.getTime()) && d.getUTCFullYear() === curYear) annualRecycledWeightKg += acc;
  }

  // Rejected bags also count toward total contaminated/rejected weight
  for (const bag of rejectedBags) {
    totalRejectedWeightKg += Number(bag.rejectedWeightKg ?? bag.measuredWeightKg ?? bag.submittedWeightKg ?? 0);
  }

  const totalSubmittedWeightKg = Number(
    uniqueBags.reduce((s, b) => s + (b.measuredWeightKg ?? b.submittedWeightKg ?? 0), 0).toFixed(1)
  );

  // Earnings breakdown from verified bags (strictly ₹3/kg Green, ₹12/kg Blue × quality factor)
  let greenBagEarningsInr = 0;
  let blueBagEarningsInr = 0;
  let bagBasedEarningsInr = 0;
  let weightBasedEarningsInr = 0;
  let purityBonusesInr = 0;
  let streakBonusesInr = 0;

  for (const bag of verifiedBags) {
    const amt = bag.rewardCreditedAmount ?? bag.rewardBreakdown?.totalRewardInr ?? 0;
    if (bag.bagColor === 'green') {
      greenBagEarningsInr += amt;
    } else {
      blueBagEarningsInr += amt;
    }
    if (bag.rewardBreakdown) {
      bagBasedEarningsInr += bag.rewardBreakdown.bagRewardInr;
      weightBasedEarningsInr += bag.rewardBreakdown.weightRewardInr;
      purityBonusesInr += bag.rewardBreakdown.purityBonusInr;
      streakBonusesInr += bag.rewardBreakdown.streakBonusInr;
    }
  }

  const pendingRewardsInr = Number(
    pendingBags.reduce((s, b) => s + estimatePendingBagReward(b, config), 0).toFixed(2)
  );
  const totalWithdrawnInr = Number(
    payouts
      .filter((p) => p.status === 'completed')
      .reduce((s, p) => s + p.amount, 0)
      .toFixed(2)
  );
  const recyclingLifetimeEarningsInr = Number(
    (greenBagEarningsInr + blueBagEarningsInr).toFixed(2)
  );

  // Trends
  const purityTrend = verifiedBags.slice(-12).map((b, idx) => ({
    label: `#${idx + 1} (${new Date(b.verifiedAt || b.submittedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })})`,
    purityPct:
      b.purityPct ?? calculateBagPurity(b.acceptedWeightKg ?? 0, b.measuredWeightKg ?? 0),
    targetPct: config.cleanThresholdPct,
    bagId: b.id,
  }));

  const monthBuckets = new Map<string, { acceptedKg: number; rejectedKg: number }>();
  for (const b of verifiedBags) {
    const mk = getMonthKey(b.verifiedAt || b.submittedAt);
    const cur = monthBuckets.get(mk) || { acceptedKg: 0, rejectedKg: 0 };
    cur.acceptedKg = Number((cur.acceptedKg + (b.acceptedWeightKg ?? 0)).toFixed(1));
    cur.rejectedKg = Number((cur.rejectedKg + (b.rejectedWeightKg ?? 0)).toFixed(1));
    monthBuckets.set(mk, cur);
  }
  const monthlyWeightTrend = Array.from(monthBuckets.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([mk, vals]) => ({
      month: formatMonthLabel(mk),
      acceptedKg: vals.acceptedKg,
      rejectedKg: vals.rejectedKg,
    }));

  return {
    currentBagPurityPct,
    currentBagPurityCategory: classifyPurity(currentBagPurityPct, config),
    monthlyAveragePurityPct,
    previousMonthAveragePurityPct,
    overallAveragePurityPct,
    purityDeltaPct,
    overallPurityCategory: classifyPurity(overallAveragePurityPct, config),

    currentCleanStreak,
    longestCleanStreak,
    totalCleanBags,
    totalNonCleanBags,
    cleanBagSuccessPct,
    lastVerifiedCleanBagDate,
    unlockedMilestones: Array.from(unlockedSet).sort((a, b) => a - b),

    totalBagsSubmitted: uniqueBags.length,
    totalBagsVerified: verifiedBags.length,
    totalBagsRejected: rejectedBags.length,
    totalPendingBags: pendingBags.length,

    totalSubmittedWeightKg,
    totalAcceptedWeightKg: Number(totalAcceptedWeightKg.toFixed(1)),
    totalRejectedWeightKg: Number(totalRejectedWeightKg.toFixed(1)),
    monthlyRecycledWeightKg: Number(monthlyRecycledWeightKg.toFixed(1)),
    annualRecycledWeightKg: Number(annualRecycledWeightKg.toFixed(1)),
    lifetimeRecycledWeightKg: Number(totalAcceptedWeightKg.toFixed(1)),
    categoryWeightsKg,

    greenBagEarningsInr: Number(greenBagEarningsInr.toFixed(2)),
    blueBagEarningsInr: Number(blueBagEarningsInr.toFixed(2)),
    bagBasedEarningsInr: Number(bagBasedEarningsInr.toFixed(2)),
    weightBasedEarningsInr: Number(weightBasedEarningsInr.toFixed(2)),
    purityBonusesInr: Number(purityBonusesInr.toFixed(2)),
    streakBonusesInr: Number(streakBonusesInr.toFixed(2)),
    pendingRewardsInr,
    totalWithdrawnInr,
    availableBalanceInr: Number((resident?.walletBalance ?? 0).toFixed(2)),
    lifetimeEarningsInr: recyclingLifetimeEarningsInr,

    purityTrend,
    monthlyWeightTrend,
  };
}
