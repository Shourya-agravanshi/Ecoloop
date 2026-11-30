import type {
  LeaderboardEntry,
  LeaderboardPeriod,
  PeriodLeaderboards,
  PointsTransactionRecord,
  RecyclingBagRecord,
  ResidentProfile,
  ScoreBreakdown,
  ScoringConfig,
} from '../types.js';

export const DEFAULT_SCORING_CONFIG: ScoringConfig = {
  version: 1,
  pointsPerKg: 10,
  pointsPerVerifiedBag: 5,
  highPurityMinPct: 90,
  highPurityBonusMultiplier: 0.2,
  mediumPurityMinPct: 75,
  mediumPurityBonusMultiplier: 0.1,
  streak5BonusPoints: 20,
  streak10BonusPoints: 50,
  cleanThresholdPct: 90,
  enableWeightPoints: true,
  enableBagPoints: true,
  enablePurityBonus: true,
  enableConsistencyBonus: true,
};

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function round1(n: number): number {
  return Number(n.toFixed(1));
}

/**
 * Computes Monday 00:00:00.000Z .. Sunday 23:59:59.999Z bounds for the ISO week containing referenceDate.
 */
export function getIsoWeekBoundsUtc(referenceDate: Date): { startMs: number; endMs: number } {
  const day = referenceDate.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const start = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate() + diffToMonday,
      0,
      0,
      0,
      0
    )
  );
  const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000 - 1);
  return { startMs: start.getTime(), endMs: end.getTime() };
}

export function isTimestampInPeriod(
  isoDate: string,
  period: LeaderboardPeriod,
  referenceDate: Date = new Date()
): boolean {
  if (period === 'all_time') return true;
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return false;

  if (period === 'annual') {
    return dt.getUTCFullYear() === referenceDate.getUTCFullYear();
  }
  if (period === 'monthly') {
    return (
      dt.getUTCFullYear() === referenceDate.getUTCFullYear() &&
      dt.getUTCMonth() === referenceDate.getUTCMonth()
    );
  }
  const { startMs, endMs } = getIsoWeekBoundsUtc(referenceDate);
  const t = dt.getTime();
  return t >= startMs && t <= endMs;
}

/**
 * Pure per-bag scoring formula matching EcoLoop's transparent scoring rules:
 *   Total Bag Points = Weight Points + Bag Points + Purity Bonus + Consistency Bonus
 */
export function calculateBagPointsBreakdown(params: {
  acceptedWeightKg: number;
  purityPct: number;
  isCleanBag: boolean;
  cleanStreakAfterBag: number;
  config: ScoringConfig;
}): {
  weightPoints: number;
  bagPoints: number;
  purityBonusPoints: number;
  consistencyBonusPoints: number;
  totalPoints: number;
} {
  const { acceptedWeightKg, purityPct, isCleanBag, cleanStreakAfterBag, config } = params;

  const weightPoints =
    config.enableWeightPoints && acceptedWeightKg > 0
      ? round2(acceptedWeightKg * config.pointsPerKg)
      : 0;
  const bagPoints = config.enableBagPoints ? round2(config.pointsPerVerifiedBag) : 0;

  let purityBonusPoints = 0;
  if (config.enablePurityBonus && weightPoints > 0) {
    if (purityPct >= config.highPurityMinPct) {
      purityBonusPoints = round2(weightPoints * config.highPurityBonusMultiplier);
    } else if (purityPct >= config.mediumPurityMinPct) {
      purityBonusPoints = round2(weightPoints * config.mediumPurityBonusMultiplier);
    }
  }

  let consistencyBonusPoints = 0;
  if (config.enableConsistencyBonus && isCleanBag) {
    if (cleanStreakAfterBag === 5) {
      consistencyBonusPoints = round2(config.streak5BonusPoints);
    } else if (cleanStreakAfterBag === 10) {
      consistencyBonusPoints = round2(config.streak10BonusPoints);
    }
  }

  const totalPoints = round2(
    weightPoints + bagPoints + purityBonusPoints + consistencyBonusPoints
  );

  return {
    weightPoints,
    bagPoints,
    purityBonusPoints,
    consistencyBonusPoints,
    totalPoints,
  };
}

/**
 * Builds chronological immutable points transactions for verified bags (used during initial seed or audited recalculation).
 */
export function buildPointsTransactionsFromBags(params: {
  bags: RecyclingBagRecord[];
  config: ScoringConfig;
  actorId?: string;
  actorRole?: 'system' | 'admin' | 'worker';
  type?: 'bag_verified' | 'audit_recalculation';
  reasonPrefix?: string;
}): PointsTransactionRecord[] {
  const {
    bags,
    config,
    actorId = 'SYSTEM-SCORER',
    actorRole = 'system',
    type = 'bag_verified',
    reasonPrefix = 'Verified bag',
  } = params;

  // Group strictly verified unique bags per resident in chronological order
  const uniqueMap = new Map<string, RecyclingBagRecord>();
  for (const b of bags) {
    uniqueMap.set(b.id, b);
  }
  const byResident = new Map<string, RecyclingBagRecord[]>();
  for (const b of uniqueMap.values()) {
    if (b.status !== 'verified') continue;
    const list = byResident.get(b.residentId) || [];
    list.push(b);
    byResident.set(b.residentId, list);
  }

  const transactions: PointsTransactionRecord[] = [];
  for (const [, resBags] of byResident.entries()) {
    resBags.sort((a, b) =>
      (a.verifiedAt || a.submittedAt).localeCompare(b.verifiedAt || b.submittedAt)
    );
    let cleanStreak = 0;
    for (const bag of resBags) {
      const acceptedKg = Number(bag.acceptedWeightKg ?? 0);
      const purityPct = Number(bag.purityPct ?? 0);
      const isCleanBag = purityPct >= config.cleanThresholdPct;
      if (isCleanBag) {
        cleanStreak += 1;
      } else {
        cleanStreak = 0;
      }
      const pts = calculateBagPointsBreakdown({
        acceptedWeightKg: acceptedKg,
        purityPct,
        isCleanBag,
        cleanStreakAfterBag: cleanStreak,
        config,
      });
      const ts = bag.verifiedAt || bag.submittedAt;
      transactions.push({
        id: `PTS-${bag.id}`,
        residentId: bag.residentId,
        bagId: bag.id,
        type,
        weightPoints: pts.weightPoints,
        bagPoints: pts.bagPoints,
        purityBonusPoints: pts.purityBonusPoints,
        consistencyBonusPoints: pts.consistencyBonusPoints,
        adjustmentPoints: 0,
        totalPoints: pts.totalPoints,
        acceptedWeightKg: acceptedKg,
        verifiedBagsDelta: 1,
        cleanBagsDelta: isCleanBag ? 1 : 0,
        bagPurityPct: purityPct,
        scoringConfigVersion: config.version,
        scoringConfigSnapshot: structuredClone(config),
        timestamp: ts,
        createdAt: ts,
        actorId: bag.verifiedByWorkerId || actorId,
        actorRole,
        reason: `${reasonPrefix} ${bag.id}: ${acceptedKg.toFixed(2)} kg @ ${purityPct.toFixed(1)}% purity`,
      });
    }
  }

  return transactions.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export function computeResidentCleanStreak(
  bags: RecyclingBagRecord[],
  cleanThresholdPct: number,
  upToMs?: number
): number {
  const uniqueMap = new Map<string, RecyclingBagRecord>();
  for (const b of bags) uniqueMap.set(b.id, b);

  const verified = Array.from(uniqueMap.values())
    .filter((b) => {
      if (b.status !== 'verified') return false;
      if (upToMs !== undefined) {
        const ts = new Date(b.verifiedAt || b.submittedAt).getTime();
        if (!Number.isNaN(ts) && ts > upToMs) return false;
      }
      return true;
    })
    .sort((a, b) =>
      (a.verifiedAt || a.submittedAt).localeCompare(b.verifiedAt || b.submittedAt)
    );

  let streak = 0;
  for (const b of verified) {
    if ((b.purityPct ?? 0) >= cleanThresholdPct) {
      streak += 1;
    } else {
      streak = 0;
    }
  }
  return streak;
}

export function computeLeaderboardForPeriod(params: {
  residents: ResidentProfile[];
  bags: RecyclingBagRecord[];
  pointsTransactions: PointsTransactionRecord[];
  period: LeaderboardPeriod;
  config: ScoringConfig;
  currentResidentId?: string;
  maskPrivateFlats?: boolean;
  referenceDate?: Date;
}): LeaderboardEntry[] {
  const {
    residents,
    bags,
    pointsTransactions,
    period,
    config,
    currentResidentId,
    maskPrivateFlats = true,
    referenceDate = new Date(),
  } = params;

  // Deduplicate bags safely by ID
  const uniqueBagMap = new Map<string, RecyclingBagRecord>();
  for (const b of bags) uniqueBagMap.set(b.id, b);
  const allBags = Array.from(uniqueBagMap.values());

  const entries: LeaderboardEntry[] = residents.map((res) => {
    const resAllBags = allBags.filter((b) => b.residentId === res.id);
    const periodVerifiedBags = resAllBags.filter(
      (b) =>
        b.status === 'verified' &&
        isTimestampInPeriod(b.verifiedAt || b.submittedAt, period, referenceDate)
    );

    const periodTx = pointsTransactions.filter(
      (tx) =>
        tx.residentId === res.id &&
        isTimestampInPeriod(tx.timestamp, period, referenceDate)
    );

    let acceptedWeightKg = 0;
    let measuredWeightKg = 0;
    let cleanBagsCount = 0;
    for (const bag of periodVerifiedBags) {
      acceptedWeightKg += Number(bag.acceptedWeightKg ?? 0);
      measuredWeightKg += Number(bag.measuredWeightKg ?? 0);
      if ((bag.purityPct ?? 0) >= config.cleanThresholdPct) {
        cleanBagsCount += 1;
      }
    }
    acceptedWeightKg = round2(acceptedWeightKg);
    const verifiedBagsCount = periodVerifiedBags.length;
    const averagePurityPct =
      measuredWeightKg > 0 ? round1((acceptedWeightKg / measuredWeightKg) * 100) : 0;

    let weightPoints = 0;
    let bagPoints = 0;
    let purityBonusPoints = 0;
    let consistencyBonusPoints = 0;
    let adjustmentPoints = 0;

    for (const tx of periodTx) {
      weightPoints += tx.weightPoints;
      bagPoints += tx.bagPoints;
      purityBonusPoints += tx.purityBonusPoints;
      consistencyBonusPoints += tx.consistencyBonusPoints;
      adjustmentPoints += tx.adjustmentPoints;
    }

    weightPoints = round2(weightPoints);
    bagPoints = round2(bagPoints);
    purityBonusPoints = round2(purityBonusPoints);
    consistencyBonusPoints = round2(consistencyBonusPoints);
    adjustmentPoints = round2(adjustmentPoints);
    const totalPoints = round2(
      Math.max(
        0,
        weightPoints + bagPoints + purityBonusPoints + consistencyBonusPoints + adjustmentPoints
      )
    );

    const cleanStreak = computeResidentCleanStreak(resAllBags, config.cleanThresholdPct);

    const breakdown: ScoreBreakdown = {
      acceptedWeightKg: round1(acceptedWeightKg),
      verifiedBagsCount,
      cleanBagsCount,
      averagePurityPct,
      cleanStreak,
      weightPoints,
      bagPoints,
      purityBonusPoints,
      consistencyBonusPoints,
      adjustmentPoints,
      totalPoints,
    };

    const isSelf = currentResidentId ? res.id === currentResidentId : false;
    const flatHidden = maskPrivateFlats && res.privacyHideFlat && !isSelf;

    return {
      rank: 0,
      residentId: res.id,
      name: res.name,
      avatarUrl: res.avatarUrl,
      society: res.society || 'Indiranagar Society',
      flatNumber: flatHidden ? 'Flat Protected' : res.apartment || 'Apartment',
      ward: res.ward,
      points: totalPoints,
      totalKg: round1(acceptedWeightKg),
      verifiedBags: verifiedBagsCount,
      cleanBags: cleanBagsCount,
      averagePurityPct,
      weeklyStreak: cleanStreak,
      scoreBreakdown: breakdown,
      badges: res.badges || ['Eco Recycler'],
      isCurrentUser: isSelf,
    };
  });

  // Deterministic multi-level ranking sort:
  // 1. Highest total points
  // 2. Higher accepted recyclable weight
  // 3. Higher average purity
  // 4. More clean verified bags
  // 5. Resident ID fallback
  entries.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.totalKg !== a.totalKg) return b.totalKg - a.totalKg;
    if (b.averagePurityPct !== a.averagePurityPct) {
      return b.averagePurityPct - a.averagePurityPct;
    }
    if (b.cleanBags !== a.cleanBags) return b.cleanBags - a.cleanBags;
    return a.residentId.localeCompare(b.residentId);
  });

  for (let i = 0; i < entries.length; i++) {
    entries[i].rank = i + 1;
    entries[i].pointsToNextRank =
      i === 0 ? 0 : round2(Math.max(1, entries[i - 1].points - entries[i].points + 1));
  }

  return entries;
}

export function computeAllPeriodLeaderboards(params: {
  residents: ResidentProfile[];
  bags: RecyclingBagRecord[];
  pointsTransactions: PointsTransactionRecord[];
  config: ScoringConfig;
  currentResidentId?: string;
  maskPrivateFlats?: boolean;
  referenceDate?: Date;
}): PeriodLeaderboards {
  return {
    weekly: computeLeaderboardForPeriod({ ...params, period: 'weekly' }),
    monthly: computeLeaderboardForPeriod({ ...params, period: 'monthly' }),
    annual: computeLeaderboardForPeriod({ ...params, period: 'annual' }),
    all_time: computeLeaderboardForPeriod({ ...params, period: 'all_time' }),
  };
}
