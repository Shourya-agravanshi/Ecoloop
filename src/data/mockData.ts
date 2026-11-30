import type {
  AdminKpi,
  DepositRecord,
  FlaggedBagRecord,
  KioskRecord,
  PickupTask,
  PurityBandKey,
  PurityIssue,
  SampleBagScenario,
  WeeklyPurityPoint,
  WorkerWeeklyPoint,
} from '../types.js';

export const SAMPLE_RATES = {
  blue: 12, // Rs/kg sample rate
  green: 3, // Rs/kg sample rate
} as const;

export function getPurityBand(purityPct: number): {
  band: PurityBandKey;
  factor: number;
  labelEn: string;
  labelHi: string;
  actionEn: string;
  actionHi: string;
} {
  if (purityPct >= 90) {
    return {
      band: 'full',
      factor: 1.0,
      labelEn: '90%+ (Full Pay)',
      labelHi: '90%+ (पूरा इनाम)',
      actionEn: 'Accept · Full Payout (1.0×)',
      actionHi: 'स्वीकृत · पूरा भुगतान (1.0×)',
    };
  }
  if (purityPct >= 60) {
    return {
      band: 'half',
      factor: 0.5,
      labelEn: '60–89% (Half Pay)',
      labelHi: '60–89% (आधा इनाम)',
      actionEn: 'Reduced Pay (0.5×) · Show Errors',
      actionHi: 'आधा भुगतान (0.5×) · सुधार दिखाएं',
    };
  }
  if (purityPct >= 40) {
    return {
      band: 'low',
      factor: 0.1,
      labelEn: '40–59% (10% Pay)',
      labelHi: '40–59% (10% इनाम)',
      actionEn: 'Minimal Pay (0.1×) · Show Errors',
      actionHi: 'कम भुगतान (0.1×) · सुधार दिखाएं',
    };
  }
  return {
    band: 'reject',
    factor: 0,
    labelEn: '<40% (Rejected)',
    labelHi: '<40% (अस्वीकृत)',
    actionEn: 'Rejected (0×) · Re-sort Required',
    actionHi: 'अस्वीकृत (0×) · दोबारा छांटें',
  };
}

export function buildDepositRecord(
  id: string,
  date: string,
  kioskName: string,
  bagColor: 'green' | 'blue',
  weightKg: number,
  purityPct: number
): DepositRecord {
  const clampedPurity = Math.max(0, Math.min(100, Math.round(purityPct)));
  const bandInfo = getPurityBand(clampedPurity);
  const rewardInr = Number((weightKg * SAMPLE_RATES[bagColor] * bandInfo.factor).toFixed(2));
  return {
    id,
    date,
    kioskName,
    bagColor,
    weightKg: Number(weightKg.toFixed(1)),
    purityPct: clampedPurity,
    band: bandInfo.band,
    rewardInr,
  };
}

export const RESIDENT_DEPOSITS_BY_ID: Record<string, DepositRecord[]> = {
  'RES-1042': [
    buildDepositRecord('DEP-908', '12 Nov 2026', 'Indiranagar 100ft Rd', 'blue', 3.4, 96),
    buildDepositRecord('DEP-904', '10 Nov 2026', 'Indiranagar 100ft Rd', 'green', 4.8, 94),
    buildDepositRecord('DEP-897', '07 Nov 2026', 'CMH Road Metro', 'blue', 2.6, 91),
    buildDepositRecord('DEP-889', '04 Nov 2026', 'Indiranagar 100ft Rd', 'green', 5.2, 84),
    buildDepositRecord('DEP-881', '01 Nov 2026', 'Indiranagar 100ft Rd', 'blue', 4.1, 93),
    buildDepositRecord('DEP-872', '28 Oct 2026', 'Domlur Flyover Kiosk', 'blue', 3.0, 76),
    buildDepositRecord('DEP-864', '24 Oct 2026', 'Indiranagar 100ft Rd', 'green', 4.5, 58),
    buildDepositRecord('DEP-859', '19 Oct 2026', 'CMH Road Metro', 'blue', 2.9, 92),
  ],
  'RES-1043': [
    buildDepositRecord('DEP-912', '14 Nov 2026', 'CMH Road Metro', 'blue', 3.2, 88),
    buildDepositRecord('DEP-905', '11 Nov 2026', 'Indiranagar 100ft Rd', 'green', 4.0, 92),
    buildDepositRecord('DEP-899', '08 Nov 2026', 'CMH Road Metro', 'blue', 2.4, 64),
    buildDepositRecord('DEP-890', '03 Nov 2026', 'CMH Road Metro', 'green', 5.0, 79),
    buildDepositRecord('DEP-875', '29 Oct 2026', 'Indiranagar 100ft Rd', 'blue', 3.8, 46),
    buildDepositRecord('DEP-861', '22 Oct 2026', 'CMH Road Metro', 'green', 4.2, 91),
  ],
  'RES-1044': [
    buildDepositRecord('DEP-915', '15 Nov 2026', 'Indiranagar 100ft Rd', 'blue', 4.6, 98),
    buildDepositRecord('DEP-907', '12 Nov 2026', 'Indiranagar 100ft Rd', 'green', 5.5, 95),
    buildDepositRecord('DEP-896', '08 Nov 2026', 'CMH Road Metro', 'blue', 3.9, 94),
    buildDepositRecord('DEP-885', '04 Nov 2026', 'Indiranagar 100ft Rd', 'green', 4.8, 87),
    buildDepositRecord('DEP-878', '30 Oct 2026', 'Indiranagar 100ft Rd', 'blue', 4.1, 96),
    buildDepositRecord('DEP-869', '25 Oct 2026', 'Indiranagar 100ft Rd', 'green', 5.1, 92),
  ],
  'RES-1045': [
    buildDepositRecord('DEP-910', '13 Nov 2026', 'Indiranagar 100ft Rd', 'blue', 2.2, 74),
    buildDepositRecord('DEP-902', '09 Nov 2026', 'CMH Road Metro', 'green', 3.6, 62),
    buildDepositRecord('DEP-893', '05 Nov 2026', 'Indiranagar 100ft Rd', 'blue', 1.8, 35),
    buildDepositRecord('DEP-882', '31 Oct 2026', 'Indiranagar 100ft Rd', 'green', 4.1, 54),
    buildDepositRecord('DEP-871', '26 Oct 2026', 'CMH Road Metro', 'blue', 2.7, 91),
    buildDepositRecord('DEP-860', '20 Oct 2026', 'Indiranagar 100ft Rd', 'green', 3.3, 48),
  ],
  'RES-1046': [
    buildDepositRecord('DEP-916', '15 Nov 2026', 'Domlur Flyover Kiosk', 'blue', 5.2, 99),
    buildDepositRecord('DEP-911', '13 Nov 2026', 'Domlur Flyover Kiosk', 'green', 6.4, 97),
    buildDepositRecord('DEP-900', '09 Nov 2026', 'New Thippasandra Main', 'blue', 4.5, 95),
    buildDepositRecord('DEP-891', '05 Nov 2026', 'Domlur Flyover Kiosk', 'green', 5.8, 93),
    buildDepositRecord('DEP-880', '01 Nov 2026', 'Domlur Flyover Kiosk', 'blue', 4.9, 89),
    buildDepositRecord('DEP-870', '27 Oct 2026', 'New Thippasandra Main', 'green', 5.4, 96),
  ],
};

export const RESIDENT_DEPOSITS: DepositRecord[] = RESIDENT_DEPOSITS_BY_ID['RES-1042'];

export const RESIDENT_PURITY_ISSUES: PurityIssue[] = [
  {
    id: 'ISS-1',
    depositDate: '25 Aug 2026',
    bagColor: 'green',
    wrongItemEn: 'Foil chips packet & 2 plastic bottle caps',
    wrongItemHi: 'चिप्स का चमकदार पैकेट और 2 प्लास्टिक ढक्कन',
    feedbackEn: 'Multi-layer snack wrappers and plastic caps do not decompose. Keep dry wrappers out of kitchen waste. (Resolved on onboarding — 12-week clean streak maintained since!)',
    feedbackHi: 'चिप्स के पैकेट और प्लास्टिक ढक्कन सड़ते नहीं हैं। इन्हें गीले कचरे से अलग रखें। (शुरुआती सुधार — इसके बाद से 12 सप्ताह स्वच्छ स्ट्रीक बनी है!)',
    correctBag: 'blue',
    purityDropPct: 26,
  },
  {
    id: 'ISS-2',
    depositDate: '18 Aug 2026',
    bagColor: 'blue',
    wrongItemEn: 'Food-soiled biryani paper box & wet tea bags',
    wrongItemHi: 'तेल/खाने से सना कागज़ का डिब्बा और गीली चायपत्ती',
    feedbackEn: 'Wet food stains spoil dry cardboard recycling. Scrape off food scraps and put soiled napkins in Green. (Resolved early)',
    feedbackHi: 'गीला खाना सूखे कागज़ को खराब कर देता है। बचा खाना और गीले नैपकिन हरे बैग में डालें।',
    correctBag: 'green',
    purityDropPct: 48,
  },
  {
    id: 'ISS-3',
    depositDate: '16 Aug 2026',
    bagColor: 'green',
    wrongItemEn: 'Milk pouch (LDPE plastic)',
    wrongItemHi: 'दूध की प्लास्टिक थैली',
    feedbackEn: 'Rinse milk pouches briefly, shake dry, and drop them in your Blue bag for full ₹12/kg rate.',
    feedbackHi: 'दूध की थैली को हल्का धोकर सुखाएं और नीले बैग में डालें ताकि पूरा ₹12/kg मिले।',
    correctBag: 'blue',
    purityDropPct: 14,
  },
];

export const RESIDENT_8WEEK_PURITY_BY_ID: Record<string, WeeklyPurityPoint[]> = {
  'RES-1042': [
    { week: 'Wk 1', weekHi: 'सप्ताह 1', purity: 66, target: 90 },
    { week: 'Wk 2', weekHi: 'सप्ताह 2', purity: 73, target: 90 },
    { week: 'Wk 3', weekHi: 'सप्ताह 3', purity: 79, target: 90 },
    { week: 'Wk 4', weekHi: 'सप्ताह 4', purity: 84, target: 90 },
    { week: 'Wk 5', weekHi: 'सप्ताह 5', purity: 81, target: 90 },
    { week: 'Wk 6', weekHi: 'सप्ताह 6', purity: 91, target: 90 },
    { week: 'Wk 7', weekHi: 'सप्ताह 7', purity: 94, target: 90 },
    { week: 'Wk 8', weekHi: 'सप्ताह 8', purity: 96, target: 90 },
  ],
  'RES-1043': [
    { week: 'Wk 1', weekHi: 'सप्ताह 1', purity: 54, target: 90 },
    { week: 'Wk 2', weekHi: 'सप्ताह 2', purity: 62, target: 90 },
    { week: 'Wk 3', weekHi: 'सप्ताह 3', purity: 71, target: 90 },
    { week: 'Wk 4', weekHi: 'सप्ताह 4', purity: 68, target: 90 },
    { week: 'Wk 5', weekHi: 'सप्ताह 5', purity: 79, target: 90 },
    { week: 'Wk 6', weekHi: 'सप्ताह 6', purity: 83, target: 90 },
    { week: 'Wk 7', weekHi: 'सप्ताह 7', purity: 92, target: 90 },
    { week: 'Wk 8', weekHi: 'सप्ताह 8', purity: 88, target: 90 },
  ],
  'RES-1044': [
    { week: 'Wk 1', weekHi: 'सप्ताह 1', purity: 82, target: 90 },
    { week: 'Wk 2', weekHi: 'सप्ताह 2', purity: 86, target: 90 },
    { week: 'Wk 3', weekHi: 'सप्ताह 3', purity: 90, target: 90 },
    { week: 'Wk 4', weekHi: 'सप्ताह 4', purity: 87, target: 90 },
    { week: 'Wk 5', weekHi: 'सप्ताह 5', purity: 94, target: 90 },
    { week: 'Wk 6', weekHi: 'सप्ताह 6', purity: 95, target: 90 },
    { week: 'Wk 7', weekHi: 'सप्ताह 7', purity: 96, target: 90 },
    { week: 'Wk 8', weekHi: 'सप्ताह 8', purity: 98, target: 90 },
  ],
  'RES-1045': [
    { week: 'Wk 1', weekHi: 'सप्ताह 1', purity: 42, target: 90 },
    { week: 'Wk 2', weekHi: 'सप्ताह 2', purity: 48, target: 90 },
    { week: 'Wk 3', weekHi: 'सप्ताह 3', purity: 56, target: 90 },
    { week: 'Wk 4', weekHi: 'सप्ताह 4', purity: 38, target: 90 },
    { week: 'Wk 5', weekHi: 'सप्ताह 5', purity: 54, target: 90 },
    { week: 'Wk 6', weekHi: 'सप्ताह 6', purity: 62, target: 90 },
    { week: 'Wk 7', weekHi: 'सप्ताह 7', purity: 71, target: 90 },
    { week: 'Wk 8', weekHi: 'सप्ताह 8', purity: 74, target: 90 },
  ],
  'RES-1046': [
    { week: 'Wk 1', weekHi: 'सप्ताह 1', purity: 85, target: 90 },
    { week: 'Wk 2', weekHi: 'सप्ताह 2', purity: 89, target: 90 },
    { week: 'Wk 3', weekHi: 'सप्ताह 3', purity: 91, target: 90 },
    { week: 'Wk 4', weekHi: 'सप्ताह 4', purity: 93, target: 90 },
    { week: 'Wk 5', weekHi: 'सप्ताह 5', purity: 95, target: 90 },
    { week: 'Wk 6', weekHi: 'सप्ताह 6', purity: 96, target: 90 },
    { week: 'Wk 7', weekHi: 'सप्ताह 7', purity: 97, target: 90 },
    { week: 'Wk 8', weekHi: 'सप्ताह 8', purity: 99, target: 90 },
  ],
};

export const RESIDENT_8WEEK_PURITY: WeeklyPurityPoint[] = RESIDENT_8WEEK_PURITY_BY_ID['RES-1042'];

export interface CalculatedPurityStats {
  deposits: DepositRecord[];
  weeklyPurity: WeeklyPurityPoint[];
  averagePurityPct: number;
  weightedPurityPct: number;
  latestWeekPurityPct: number;
  payoutBandLabel: string;
  payoutBandSummary: string;
  fullPayCount: number;
  totalDepositsCount: number;
}

export function calculateResidentPurityStats(
  residentId: string,
  customDeposits?: DepositRecord[]
): CalculatedPurityStats {
  const deposits =
    customDeposits ||
    RESIDENT_DEPOSITS_BY_ID[residentId] || [
      buildDepositRecord(`DEP-${residentId}-1`, '14 Nov 2026', 'Indiranagar 100ft Rd', 'blue', 2.4, 88),
      buildDepositRecord(`DEP-${residentId}-2`, '10 Nov 2026', 'Indiranagar 100ft Rd', 'green', 3.1, 79),
    ];

  const weeklyPurity: WeeklyPurityPoint[] =
    RESIDENT_8WEEK_PURITY_BY_ID[residentId] ||
    deposits
      .slice()
      .reverse()
      .map((d, idx) => ({
        week: `Wk ${idx + 1}`,
        weekHi: `सप्ताह ${idx + 1}`,
        purity: d.purityPct,
        target: 90,
      }));

  const count = deposits.length;
  const averagePurityPct =
    count > 0
      ? Number((deposits.reduce((sum, d) => sum + d.purityPct, 0) / count).toFixed(1))
      : 0;

  const totalWeight = deposits.reduce((sum, d) => sum + d.weightKg, 0);
  const weightedPurityPct =
    totalWeight > 0
      ? Number(
          (deposits.reduce((sum, d) => sum + d.purityPct * d.weightKg, 0) / totalWeight).toFixed(1)
        )
      : averagePurityPct;

  const latestWeekPurityPct =
    weeklyPurity.length > 0 ? weeklyPurity[weeklyPurity.length - 1].purity : averagePurityPct;

  const fullPayCount = deposits.filter((d) => d.purityPct >= 90).length;
  const bandInfo = getPurityBand(averagePurityPct);

  const payoutBandSummary =
    averagePurityPct >= 90
      ? `Full payout band (${fullPayCount}/${count} bags 90%+)`
      : averagePurityPct >= 60
      ? `${bandInfo.labelEn} · ${fullPayCount}/${count} bags at 90%+`
      : `${bandInfo.labelEn} · Sort dry & wet separately for 90%+`;

  return {
    deposits,
    weeklyPurity,
    averagePurityPct,
    weightedPurityPct,
    latestWeekPurityPct,
    payoutBandLabel: bandInfo.labelEn,
    payoutBandSummary,
    fullPayCount,
    totalDepositsCount: count,
  };
}

export const WORKER_INITIAL_PICKUPS: PickupTask[] = [
  {
    id: 'PKP-401',
    household: 'Meera Nair · Apt 3B',
    address: '12th Main, HAL 2nd Stage, Indiranagar',
    ward: 'Ward 14',
    greenBags: 2,
    blueBags: 1,
    estWeightKg: 8.5,
    commissionInr: 18.5,
    timeSlot: '08:30 AM',
    status: 'deposited',
  },
  {
    id: 'PKP-402',
    household: 'Arjun & Kavita Reddy',
    address: '6th Cross, Defence Colony, Indiranagar',
    ward: 'Ward 14',
    greenBags: 1,
    blueBags: 2,
    estWeightKg: 9.2,
    commissionInr: 26.2,
    timeSlot: '09:15 AM',
    status: 'collected',
  },
  {
    id: 'PKP-403',
    household: 'Suresh Iyer · Villa 14',
    address: '80 Feet Road, Near CMH Park',
    ward: 'Ward 14',
    greenBags: 2,
    blueBags: 2,
    estWeightKg: 11.4,
    commissionInr: 31.0,
    timeSlot: '10:00 AM',
    status: 'pending',
  },
  {
    id: 'PKP-404',
    household: 'Neha & Vikram Joshi',
    address: '4th Cross, New Thippasandra',
    ward: 'Ward 15',
    greenBags: 1,
    blueBags: 3,
    estWeightKg: 10.6,
    commissionInr: 33.4,
    timeSlot: '10:45 AM',
    status: 'pending',
  },
  {
    id: 'PKP-405',
    household: 'Shanti Apartments (Block A)',
    address: '100 Feet Road, Lane 3, Indiranagar',
    ward: 'Ward 14',
    greenBags: 4,
    blueBags: 3,
    estWeightKg: 19.0,
    commissionInr: 48.5,
    timeSlot: '11:30 AM',
    status: 'pending',
  },
];

export const WORKER_WEEKLY_STATS: WorkerWeeklyPoint[] = [
  { day: 'Mon', dayHi: 'सोम', kgCollected: 62, serviceRounds: 4 },
  { day: 'Tue', dayHi: 'मंगल', kgCollected: 74, serviceRounds: 5 },
  { day: 'Wed', dayHi: 'बुध', kgCollected: 69, serviceRounds: 4 },
  { day: 'Thu', dayHi: 'गुरु', kgCollected: 85, serviceRounds: 6 },
  { day: 'Fri', dayHi: 'शुक्र', kgCollected: 91, serviceRounds: 6 },
  { day: 'Sat', dayHi: 'शनि', kgCollected: 108, serviceRounds: 7 },
  { day: 'Sun', dayHi: 'रवि', kgCollected: 54, serviceRounds: 3 },
];

export const ADMIN_KPIS: AdminKpi[] = [
  {
    id: 'participation',
    labelEn: 'Household Participation',
    labelHi: 'परिवार भागीदारी',
    valueDisplay: '46.8%',
    targetDisplay: '40%',
    progressPct: 100,
    metTarget: true,
    subtextEn: '1,420 of 3,034 pilot homes active',
    subtextHi: '3,034 में से 1,420 परिवार सक्रिय',
  },
  {
    id: 'contamination',
    labelEn: 'Contamination Reduction',
    labelHi: 'मिलावट में कमी',
    valueDisplay: '54.2%',
    targetDisplay: '50%',
    progressPct: 100,
    metTarget: true,
    subtextEn: 'Dropped from 38% to 17.4%',
    subtextHi: '38% से घटकर 17.4% हुई',
  },
  {
    id: 'ai-accuracy',
    labelEn: 'AI Purity Accuracy',
    labelHi: 'AI शुद्धता सटीकता',
    valueDisplay: '93.4%',
    targetDisplay: '90%+',
    progressPct: 93.4,
    metTarget: true,
    subtextEn: 'Validated on 620 audited bags',
    subtextHi: '620 बैगों की जांच पर आधारित',
  },
  {
    id: 'ledger',
    labelEn: 'Payout Ledger Accuracy',
    labelHi: 'भुगतान खाता सटीकता',
    valueDisplay: '100%',
    targetDisplay: '100%',
    progressPct: 100,
    metTarget: true,
    subtextEn: 'Zero UPI reconciliation drift',
    subtextHi: 'शून्य UPI अंतर पाया गया',
  },
  {
    id: 'tx-time',
    labelEn: 'Median Time / Transaction',
    labelHi: 'औसत लेनदेन समय',
    valueDisplay: '44 s',
    targetDisplay: '≤ 60 s',
    progressPct: 100,
    metTarget: true,
    subtextEn: 'Weigh + AI scan + UPI credit',
    subtextHi: 'वजन + AI जांच + UPI भुगतान',
  },
];

export const ADMIN_PARTICIPATION_SERIES = [
  { week: 'W1', participation: 14, target: 40 },
  { week: 'W2', participation: 19, target: 40 },
  { week: 'W3', participation: 25, target: 40 },
  { week: 'W4', participation: 31, target: 40 },
  { week: 'W5', participation: 36, target: 40 },
  { week: 'W6', participation: 41, target: 40 },
  { week: 'W7', participation: 44, target: 40 },
  { week: 'W8', participation: 46.8, target: 40 },
];

export const ADMIN_CONTAMINATION_SERIES = [
  { ward: 'Ward 14 (Indiranagar)', before: 41, after: 15 },
  { ward: 'Ward 14 (HAL & CMH)', before: 38, after: 14 },
  { ward: 'Ward 15 (Domlur)', before: 44, after: 18 },
  { ward: 'Ward 15 (Thippasandra)', before: 37, after: 16 },
];

export const ADMIN_DIVERSION_SERIES = [
  { week: 'W1', greenKg: 1120, blueKg: 680 },
  { week: 'W2', greenKg: 1480, blueKg: 910 },
  { week: 'W3', greenKg: 1890, blueKg: 1180 },
  { week: 'W4', greenKg: 2340, blueKg: 1420 },
  { week: 'W5', greenKg: 2680, blueKg: 1690 },
  { week: 'W6', greenKg: 3120, blueKg: 1960 },
  { week: 'W7', greenKg: 3490, blueKg: 2210 },
  { week: 'W8', greenKg: 3820, blueKg: 2480 },
];

export const ADMIN_RESALE_SERIES = [
  { material: 'PET & HDPE', revenueInr: 42800 },
  { material: 'Cardboard/Paper', revenueInr: 31400 },
  { material: 'Metal Cans', revenueInr: 18900 },
  { material: 'Compost Output', revenueInr: 14200 },
];

export const ADMIN_KIOSKS: KioskRecord[] = [
  {
    id: 'K-BLR-01',
    location: 'Indiranagar 100ft Rd',
    ward: 'Ward 14',
    greenBagStock: 145,
    blueBagStock: 120,
    binFillPct: 68,
    online: true,
    lastSync: '2 mins ago',
  },
  {
    id: 'K-BLR-02',
    location: 'CMH Road Metro Gate 2',
    ward: 'Ward 14',
    greenBagStock: 88,
    blueBagStock: 64,
    binFillPct: 86,
    online: true,
    lastSync: '1 min ago',
  },
  {
    id: 'K-BLR-03',
    location: 'HAL 2nd Stage (12th Main)',
    ward: 'Ward 14',
    greenBagStock: 112,
    blueBagStock: 98,
    binFillPct: 53,
    online: true,
    lastSync: '3 mins ago',
  },
  {
    id: 'K-BLR-04',
    location: 'Domlur Flyover Market',
    ward: 'Ward 15',
    greenBagStock: 34,
    blueBagStock: 28,
    binFillPct: 92,
    online: true,
    lastSync: '4 mins ago',
  },
  {
    id: 'K-BLR-05',
    location: 'New Thippasandra Main',
    ward: 'Ward 15',
    greenBagStock: 170,
    blueBagStock: 155,
    binFillPct: 44,
    online: true,
    lastSync: 'Just now',
  },
  {
    id: 'K-BLR-06',
    location: 'Domlur BDA Complex',
    ward: 'Ward 15',
    greenBagStock: 65,
    blueBagStock: 52,
    binFillPct: 76,
    online: true,
    lastSync: '5 mins ago',
  },
];

export const ADMIN_FLAGGED_BAGS: FlaggedBagRecord[] = [
  {
    id: 'FLG-01',
    bagCode: 'BAG-8821',
    residentName: 'Deepak Kulkarni · #402',
    kioskId: 'K-BLR-02',
    bagColor: 'blue',
    weightKg: 3.1,
    aiPurityPct: 54,
    reasonEn: 'Wet kitchen waste detected inside Blue dry bag',
    reasonHi: 'नीले सूखे बैग के अंदर गीला रसोई कचरा मिला',
    timestamp: '10:12 AM',
    reviewStatus: 'awaiting',
  },
  {
    id: 'FLG-02',
    bagCode: 'BAG-8817',
    residentName: 'Sunita Rao · #18B',
    kioskId: 'K-BLR-03',
    bagColor: 'green',
    weightKg: 4.4,
    aiPurityPct: 68,
    reasonEn: '2 foil snack wrappers visible in Green bag',
    reasonHi: 'हरे बैग में 2 चमकदार चिप्स पैकेट दिखे',
    timestamp: '09:48 AM',
    reviewStatus: 'awaiting',
  },
  {
    id: 'FLG-03',
    bagCode: 'BAG-8809',
    residentName: 'Farhan Siddiqui · #77',
    kioskId: 'K-BLR-01',
    bagColor: 'blue',
    weightKg: 2.2,
    aiPurityPct: 35,
    reasonEn: 'Unclean diapers & organic scraps (>60% contamination)',
    reasonHi: 'गंदे डायपर और गीला कचरा (60% से अधिक मिलावट)',
    timestamp: '09:05 AM',
    reviewStatus: 'awaiting',
  },
  {
    id: 'FLG-04',
    bagCode: 'BAG-8794',
    residentName: 'Lakshmi Menon · #209',
    kioskId: 'K-BLR-04',
    bagColor: 'green',
    weightKg: 3.9,
    aiPurityPct: 87,
    reasonEn: 'Borderline score (87%) — resident requested recount',
    reasonHi: 'सीमा के पास स्कोर (87%) — निवासी ने दोबारा जांच मांगी',
    timestamp: '08:30 AM',
    reviewStatus: 'awaiting',
  },
];

export const SAMPLE_BAG_SCENARIOS: SampleBagScenario[] = [
  {
    id: 'blue-clean',
    titleEn: 'Clean Blue Bag (4.85 kg)',
    titleHi: 'साफ नीला बैग (4.85 kg)',
    imageUrl: '/src/assets/images/sample_blue_clean_1794550459860.jpg',
    bagColor: 'blue',
    weightKg: 4.85,
    purityPct: 96,
    items: [
      {
        nameEn: 'Clear PET Water Bottles (×4)',
        nameHi: 'साफ प्लास्टिक पानी की बोतलें (×4)',
        confidencePct: 98,
        isCorrectForBag: true,
        noteEn: 'Dry recyclable plastic — accepted',
        noteHi: 'सूखा प्लास्टिक — स्वीकार्य',
      },
      {
        nameEn: 'Flattened Cardboard Cartons',
        nameHi: 'चपटे गत्ते के डिब्बे',
        confidencePct: 96,
        isCorrectForBag: true,
        noteEn: 'Clean dry paperboard — accepted',
        noteHi: 'साफ सूखा गत्ता — स्वीकार्य',
      },
      {
        nameEn: 'Newspapers & Magazines',
        nameHi: 'अखबार और पत्रिकाएं',
        confidencePct: 95,
        isCorrectForBag: true,
        noteEn: 'Dry paper fibre — accepted',
        noteHi: 'सूखा कागज़ — स्वीकार्य',
      },
      {
        nameEn: 'Aluminium Beverage Cans (×5)',
        nameHi: 'एल्युमीनियम कैन (×5)',
        confidencePct: 94,
        isCorrectForBag: true,
        noteEn: 'High-value metal recyclable — accepted',
        noteHi: 'कीमती धातु — स्वीकार्य',
      },
    ],
  },
  {
    id: 'green-mixed',
    titleEn: 'Mixed Green Bag (4.20 kg)',
    titleHi: 'मिलावट वाला हरा बैग (4.20 kg)',
    imageUrl: '/src/assets/images/sample_green_mixed_1794550460203.jpg',
    bagColor: 'green',
    weightKg: 4.2,
    purityPct: 72,
    items: [
      {
        nameEn: 'Vegetable Peels & Kitchen Scraps',
        nameHi: 'सब्जी के छिलके और रसोई कचरा',
        confidencePct: 97,
        isCorrectForBag: true,
        noteEn: 'Biodegradable organic waste — accepted',
        noteHi: 'जैविक खाद योग्य कचरा — स्वीकार्य',
      },
      {
        nameEn: 'Banana Peels & Fruit Rinds',
        nameHi: 'केले और फलों के छिलके',
        confidencePct: 95,
        isCorrectForBag: true,
        noteEn: 'Compostable organic matter — accepted',
        noteHi: 'जैविक कचरा — स्वीकार्य',
      },
      {
        nameEn: 'Multi-layer Foil Chips Packet',
        nameHi: 'चमकदार चिप्स का प्लास्टिक पैकेट',
        confidencePct: 94,
        isCorrectForBag: false,
        noteEn: 'Contaminant: move to Blue Bag',
        noteHi: 'ग़लत बैग: इसे नीले बैग में डालें',
      },
      {
        nameEn: 'Red Plastic Bottle Cap (HDPE)',
        nameHi: 'लाल प्लास्टिक बोतल का ढक्कन',
        confidencePct: 91,
        isCorrectForBag: false,
        noteEn: 'Contaminant: move to Blue Bag',
        noteHi: 'ग़लत बैग: इसे नीले बैग में डालें',
      },
    ],
  },
  {
    id: 'green-clean',
    titleEn: 'Clean Green Bag (3.75 kg)',
    titleHi: 'साफ हरा बैग (3.75 kg)',
    imageUrl: '/src/assets/images/sample_green_clean_1794550461199.jpg',
    bagColor: 'green',
    weightKg: 3.75,
    purityPct: 98,
    items: [
      {
        nameEn: 'Fruit & Vegetable Peels',
        nameHi: 'फल और सब्जी के छिलके',
        confidencePct: 98,
        isCorrectForBag: true,
        noteEn: 'Pure compostable organics — accepted',
        noteHi: 'शुद्ध जैविक कचरा — स्वीकार्य',
      },
      {
        nameEn: 'Spent Tea Leaves',
        nameHi: 'इस्तेमाल की हुई चायपत्ती',
        confidencePct: 95,
        isCorrectForBag: true,
        noteEn: 'Rich compost nitrogen source — accepted',
        noteHi: 'खाद के लिए उत्तम — स्वीकार्य',
      },
      {
        nameEn: 'Dry Garden Leaves',
        nameHi: 'सूखे बगीचे के पत्ते',
        confidencePct: 94,
        isCorrectForBag: true,
        noteEn: 'Biodegradable brown carbon — accepted',
        noteHi: 'जैविक सूखे पत्ते — स्वीकार्य',
      },
    ],
  },
];
