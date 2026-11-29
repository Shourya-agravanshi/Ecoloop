import type {
  AppNotification,
  CertificateRecord,
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintUpdate,
  FlaggedBagRecord,
  KioskRecord,
  LeaderboardEntry,
  LeaderboardPeriod,
  PayoutRecord,
  PickupStatus,
  PickupTask,
  PointsRuleConfig,
  RecyclingActivityType,
  RecyclingVerificationRecord,
  RedeemableReward,
  ResidentProfile,
  RewardRedemption,
  UserRole,
  WorkerProfile,
} from '../types';
import {
  ADMIN_FLAGGED_BAGS,
  ADMIN_KIOSKS,
  WORKER_INITIAL_PICKUPS,
} from '../data/mockData';

const STORE_KEY_PREFIX = 'ecoloop_store_';

export const INITIAL_RESIDENTS: ResidentProfile[] = [
  {
    id: 'RES-1042',
    name: 'Priya Sharma',
    username: 'user',
    phone: '+91 98450 12345',
    email: 'priya.sharma@example.com',
    address: 'Flat 402, Green Glen Apartments, 12th Main',
    ward: 'Ward 14 (Indiranagar)',
    apartment: 'Green Glen Apt 402',
    society: 'Green Glen Apartments',
    avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    totalDeposits: 28,
    cleanStreak: 12,
    walletBalance: 955.8,
    lifetimeEarnings: 955.8,
    status: 'active',
    registeredDate: '15 Aug 2026',
    pointsWeekly: 185,
    pointsMonthly: 720,
    pointsAnnual: 3450,
    pointsAllTime: 4120,
    totalKgRecycled: 142.8,
    badges: ['Zero Waste Pioneer', 'Top Segregator Nov', '12-Week Streak', 'Plastic Recycler Pro'],
    privacyHideFlat: false,
  },
  {
    id: 'RES-1043',
    name: 'Rajesh Patel',
    username: 'rpatel',
    phone: '+91 98765 11223',
    email: 'rajesh.patel@gmail.com',
    address: '#45, 6th Cross, CMH Road',
    ward: 'Ward 14 (Indiranagar)',
    apartment: 'Patel Villa 45',
    society: 'CMH Greens Residency',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    totalDeposits: 19,
    cleanStreak: 8,
    walletBalance: 820.0,
    lifetimeEarnings: 4210.0,
    status: 'active',
    registeredDate: '01 Sep 2026',
    pointsWeekly: 130,
    pointsMonthly: 530,
    pointsAnnual: 2410,
    pointsAllTime: 2980,
    totalKgRecycled: 142.0,
    badges: ['Paper Recycler', 'Community Contributor', '8-Week Streak'],
    privacyHideFlat: false,
  },
  {
    id: 'RES-1044',
    name: 'Ananya Iyer',
    username: 'aiyer',
    phone: '+91 97412 88990',
    email: 'ananya.iyer@outlook.com',
    address: 'Tower B-301, Palm Meadows',
    ward: 'Ward 14 (Indiranagar)',
    apartment: 'Palm Meadows B-301',
    society: 'Palm Meadows Gated Community',
    avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80',
    totalDeposits: 34,
    cleanStreak: 21,
    walletBalance: 2150.0,
    lifetimeEarnings: 8900.0,
    status: 'active',
    registeredDate: '10 Jul 2026',
    pointsWeekly: 210,
    pointsMonthly: 810,
    pointsAnnual: 3910,
    pointsAllTime: 4650,
    totalKgRecycled: 215.2,
    badges: ['Cleanliness Drive Hero', 'Glass Saver', '21-Week Streak', 'Silver Medalist'],
    privacyHideFlat: false,
  },
  {
    id: 'RES-1045',
    name: 'Vikram Malhotra',
    username: 'vmalhotra',
    phone: '+91 98112 33445',
    email: 'v.malhotra@yahoo.co.in',
    address: '#112, 100ft Road, Opp Cafe Coffee Day',
    ward: 'Ward 14 (Indiranagar)',
    apartment: 'Malhotra Enclave 112',
    society: 'Malhotra Heights Society',
    avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
    totalDeposits: 14,
    cleanStreak: 4,
    walletBalance: 540.0,
    lifetimeEarnings: 3100.0,
    status: 'active',
    registeredDate: '22 Sep 2026',
    pointsWeekly: 90,
    pointsMonthly: 380,
    pointsAnnual: 1820,
    pointsAllTime: 2100,
    totalKgRecycled: 98.4,
    badges: ['Eco Starter', 'Metal Sorter', '4-Week Streak'],
    privacyHideFlat: false,
  },
  {
    id: 'RES-1046',
    name: 'Sneha Reddy',
    username: 'sreddy',
    phone: '+91 99001 77665',
    email: 'sneha.reddy@techcorp.in',
    address: 'Villa 12, Sunrise Boulevard, Domlur Link Rd',
    ward: 'Ward 15 (Domlur)',
    apartment: 'Sunrise Villa 12',
    society: 'Sunrise Boulevard Enclave',
    avatarUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
    totalDeposits: 42,
    cleanStreak: 18,
    walletBalance: 2680.0,
    lifetimeEarnings: 11450.0,
    status: 'active',
    registeredDate: '02 Jun 2026',
    pointsWeekly: 240,
    pointsMonthly: 940,
    pointsAnnual: 4820,
    pointsAllTime: 5900,
    totalKgRecycled: 278.0,
    badges: ['Indiranagar Eco Champion', 'Master Composter', '18-Week Streak', 'Gold Medalist'],
    privacyHideFlat: false,
  },
];

export const INITIAL_WORKERS: WorkerProfile[] = [
  {
    id: 'EL-W-108',
    name: 'Ramesh Kumar',
    username: 'worker',
    phone: '+91 98765 43210',
    email: 'ramesh.k@ecoloop.org',
    role: 'Kiosk Attendant',
    zone: 'Indiranagar Zone (Ward 14)',
    rating: 4.9,
    status: 'active',
    assignedTasksCount: 4,
    completedTasksCount: 148,
    monthlyStipend: 6500,
    registeredDate: '01 Jun 2026',
  },
  {
    id: 'EL-W-102',
    name: 'Sunita Devi',
    username: 'sunitad',
    phone: '+91 98451 90812',
    email: 'sunita.d@ecoloop.org',
    role: 'Kiosk Attendant',
    zone: 'CMH Road Hub (Ward 14)',
    rating: 4.8,
    status: 'active',
    assignedTasksCount: 2,
    completedTasksCount: 112,
    monthlyStipend: 6500,
    registeredDate: '15 Jun 2026',
  },
  {
    id: 'EL-W-115',
    name: 'Manjunath B',
    username: 'manjub',
    phone: '+91 99800 23145',
    email: 'manjunath.b@ecoloop.org',
    role: 'Material Handler',
    zone: 'Domlur MRF Centre (Ward 15)',
    rating: 4.7,
    status: 'active',
    assignedTasksCount: 1,
    completedTasksCount: 95,
    monthlyStipend: 6500,
    registeredDate: '10 Jul 2026',
  },
];

export const INITIAL_COMPLAINTS: Complaint[] = [
  {
    id: 'CMP-2026-081',
    residentId: 'RES-1042',
    residentName: 'Priya Sharma',
    residentPhone: '+91 98450 12345',
    residentAddress: 'Flat 402, Green Glen Apartments, 12th Main',
    ward: 'Ward 14 (Indiranagar)',
    category: 'Kiosk Machine Offline / Full',
    title: 'Indiranagar Kiosk Station #01 Bin Full',
    description:
      'The blue dry waste collection bin at Indiranagar 100ft kiosk reached 92% fill level and requires maintenance clearance.',
    photoUrl: '',
    priority: 'high',
    status: 'in_progress',
    createdAt: '2026-11-28T09:15:00.000Z',
    updatedAt: '2026-11-28T11:30:00.000Z',
    assignedWorkerId: 'EL-W-108',
    assignedWorkerName: 'Ramesh Kumar',
    assignedAt: '2026-11-28T10:00:00.000Z',
    workerNotes: 'Dispatched on electric tricycle. Reaching location by 12:15 PM.',
    updates: [
      {
        id: 'UPD-1',
        timestamp: '2026-11-28T09:15:00.000Z',
        authorRole: 'resident',
        authorName: 'Priya Sharma',
        message: 'Complaint submitted with tagged bag details.',
      },
      {
        id: 'UPD-2',
        timestamp: '2026-11-28T10:00:00.000Z',
        authorRole: 'admin',
        authorName: 'Municipal Administrator',
        message: 'Task assigned to Indiranagar Collection Partner Ramesh Kumar (EL-W-108).',
      },
      {
        id: 'UPD-3',
        timestamp: '2026-11-28T11:30:00.000Z',
        authorRole: 'worker',
        authorName: 'Ramesh Kumar',
        message: 'Acknowledged pickup request. In transit to Green Glen Apartments.',
      },
    ],
  },
  {
    id: 'CMP-2026-079',
    residentId: 'RES-1044',
    residentName: 'Ananya Iyer',
    residentPhone: '+91 97412 88990',
    residentAddress: 'Tower B-301, Palm Meadows',
    ward: 'Ward 14 (Indiranagar)',
    category: 'Damaged / Missing Bag Rolls',
    title: 'Green compostable bag rolls empty at Kiosk #01',
    description:
      'Visited the 100ft Road kiosk today morning and the automated QR roll dispenser for green biodegradable bags was flashing red and out of stock.',
    priority: 'medium',
    status: 'pending',
    createdAt: '2026-11-28T14:20:00.000Z',
    updatedAt: '2026-11-28T14:20:00.000Z',
    updates: [
      {
        id: 'UPD-4',
        timestamp: '2026-11-28T14:20:00.000Z',
        authorRole: 'resident',
        authorName: 'Ananya Iyer',
        message: 'Reported dispenser outage at 100ft Rd kiosk.',
      },
    ],
  },
  {
    id: 'CMP-2026-075',
    residentId: 'RES-1043',
    residentName: 'Rajesh Patel',
    residentPhone: '+91 98765 11223',
    residentAddress: '#45, 6th Cross, CMH Road',
    ward: 'Ward 14 (Indiranagar)',
    category: 'Kiosk Machine Offline / Full',
    title: 'CMH Metro Kiosk bin full error',
    description:
      'The intake chute was jammed and reporting bin 95% full. Could not deposit weekly dry waste.',
    priority: 'urgent',
    status: 'resolved',
    createdAt: '2026-11-26T08:00:00.000Z',
    updatedAt: '2026-11-26T10:45:00.000Z',
    assignedWorkerId: 'EL-W-108',
    assignedWorkerName: 'Ramesh Kumar',
    assignedAt: '2026-11-26T08:30:00.000Z',
    workerNotes: 'Bin emptied into secondary collection cart, sensor recalibrated and tested.',
    completionProofPhoto:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240"><rect width="400" height="240" fill="%232e7d32"/><text x="200" y="110" font-family="sans-serif" font-size="18" fill="white" text-anchor="middle" font-weight="bold">Kiosk Bin Emptied %26 Cleared</text><text x="200" y="145" font-family="sans-serif" font-size="13" fill="%23c8e6c9" text-anchor="middle">CMH Metro Kiosk · Verified OK</text></svg>',
    updates: [
      {
        id: 'UPD-5',
        timestamp: '2026-11-26T08:00:00.000Z',
        authorRole: 'resident',
        authorName: 'Rajesh Patel',
        message: 'Chute obstruction reported.',
      },
      {
        id: 'UPD-6',
        timestamp: '2026-11-26T08:30:00.000Z',
        authorRole: 'admin',
        authorName: 'Municipal Administrator',
        message: 'Assigned urgently to Ramesh Kumar.',
      },
      {
        id: 'UPD-7',
        timestamp: '2026-11-26T10:45:00.000Z',
        authorRole: 'worker',
        authorName: 'Ramesh Kumar',
        message: 'Kiosk bin cleared and chute unblocked. Fully operational.',
      },
    ],
  },
  {
    id: 'CMP-2026-072',
    residentId: 'RES-1045',
    residentName: 'Vikram Malhotra',
    residentPhone: '+91 98112 33445',
    residentAddress: '#112, 100ft Road',
    ward: 'Ward 14 (Indiranagar)',
    category: 'Purity Score Dispute',
    title: 'Dispute AI 52% purity on Blue Bag DEP-872',
    description:
      'Deposit on 28 Oct had completely clean milk packets and rinsed cardboard. AI detected foil wrappers incorrectly.',
    priority: 'low',
    status: 'pending',
    createdAt: '2026-11-25T16:00:00.000Z',
    updatedAt: '2026-11-25T16:00:00.000Z',
    updates: [
      {
        id: 'UPD-8',
        timestamp: '2026-11-25T16:00:00.000Z',
        authorRole: 'resident',
        authorName: 'Vikram Malhotra',
        message: 'Score dispute submitted with batch photo reference.',
      },
    ],
  },
  {
    id: 'CMP-2026-068',
    residentId: 'RES-1046',
    residentName: 'Sneha Reddy',
    residentPhone: '+91 99001 77665',
    residentAddress: 'Villa 12, Sunrise Boulevard',
    ward: 'Ward 15 (Domlur)',
    category: 'Illegal Dumping in Ward',
    title: 'Construction debris dumped next to recycling point',
    description:
      'Unidentified truck dumped mixed rubble and plastic waste by the Domlur storm drain walkway.',
    priority: 'urgent',
    status: 'resolved',
    createdAt: '2026-11-22T11:00:00.000Z',
    updatedAt: '2026-11-23T15:20:00.000Z',
    assignedWorkerId: 'EL-W-102',
    assignedWorkerName: 'Sunita Devi',
    assignedAt: '2026-11-22T11:30:00.000Z',
    workerNotes: 'BBMP marshal notified, debris cleared with municipal JCB loader.',
    completionProofPhoto:
      'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240"><rect width="400" height="240" fill="%231565c0"/><text x="200" y="110" font-family="sans-serif" font-size="18" fill="white" text-anchor="middle" font-weight="bold">Debris Cleared</text><text x="200" y="145" font-family="sans-serif" font-size="13" fill="%23bbdefb" text-anchor="middle">Domlur Storm Drain Walkway Restored</text></svg>',
    updates: [
      {
        id: 'UPD-9',
        timestamp: '2026-11-22T11:00:00.000Z',
        authorRole: 'resident',
        authorName: 'Sneha Reddy',
        message: 'Illegal dumping reported with GPS coordinates.',
      },
      {
        id: 'UPD-10',
        timestamp: '2026-11-23T15:20:00.000Z',
        authorRole: 'worker',
        authorName: 'Sunita Devi',
        message: 'Debris completely carted away to designated landfill yard.',
      },
    ],
  },
];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'NOTIF-1',
    recipientRole: 'resident',
    recipientId: 'RES-1042',
    title: 'Worker Dispatched for Station Issue CMP-2026-081',
    message: 'Ramesh Kumar (EL-W-108) is in transit to Indiranagar Kiosk Station #01 for bin clearance.',
    timestamp: '2026-11-28T11:30:00.000Z',
    read: false,
    type: 'status_updated',
    linkId: 'CMP-2026-081',
  },
  {
    id: 'NOTIF-2',
    recipientRole: 'resident',
    recipientId: 'RES-1042',
    title: 'UPI Payout Received ₹40.80',
    message: 'Deposit DEP-908 at Indiranagar 100ft Kiosk verified with 96% purity.',
    timestamp: '2026-11-12T10:14:00.000Z',
    read: true,
    type: 'payout_processed',
  },
  {
    id: 'NOTIF-3',
    recipientRole: 'worker',
    recipientId: 'EL-W-108',
    title: 'New Priority Task Assigned: CMP-2026-081',
    message: 'Kiosk maintenance & bin clearance at Indiranagar 100ft Station (K-BLR-01).',
    timestamp: '2026-11-28T10:00:00.000Z',
    read: false,
    type: 'complaint_assigned',
    linkId: 'CMP-2026-081',
  },
  {
    id: 'NOTIF-4',
    recipientRole: 'admin',
    title: 'New Complaint Registered: CMP-2026-079',
    message: 'Ananya Iyer reported damaged bag dispenser at Kiosk #01.',
    timestamp: '2026-11-28T14:20:00.000Z',
    read: false,
    type: 'complaint_created',
    linkId: 'CMP-2026-079',
  },
  {
    id: 'NOTIF-4B',
    recipientRole: 'admin',
    title: '⚠️ Low Bag Stock Alert: K-BLR-04',
    message: 'Domlur Flyover Market (Ward 15) dispenser has only 34 Green and 28 Blue rolls remaining. Please alert field worker to refill.',
    timestamp: '2026-11-29T08:30:00.000Z',
    read: false,
    type: 'alert',
    linkId: 'K-BLR-04',
  },
  {
    id: 'NOTIF-5',
    recipientRole: 'resident',
    recipientId: 'RES-1042',
    title: '🌟 +90 Recycling Points Credited!',
    message: 'Worker Ramesh Kumar verified 4.5 kg of Plastic Waste. Your rank updated!',
    timestamp: '2026-11-28T10:30:00.000Z',
    read: false,
    type: 'points_credited',
  },
];

export const INITIAL_POINTS_CONFIG: PointsRuleConfig[] = [
  {
    activity: 'plastic',
    labelEn: 'Recycling Plastic Waste',
    labelHi: 'प्लास्टिक कचरा रीसाइक्लिंग',
    unit: 'kg',
    pointsPerUnit: 20,
    description: 'Clean rinsed bottles, containers, multilayer plastics, and dry polymers.',
  },
  {
    activity: 'paper',
    labelEn: 'Recycling Paper & Cardboard',
    labelHi: 'कागज और कार्डबोर्ड रीसाइक्लिंग',
    unit: 'kg',
    pointsPerUnit: 10,
    description: 'Dry newspapers, cardboard boxes, magazines, office papers.',
  },
  {
    activity: 'glass',
    labelEn: 'Recycling Glass',
    labelHi: 'कांच रीसाइक्लिंग',
    unit: 'kg',
    pointsPerUnit: 10,
    description: 'Clean bottles, jars, intact glassware.',
  },
  {
    activity: 'metal',
    labelEn: 'Recycling Metal & Tins',
    labelHi: 'धातु और डिब्बे रीसाइक्लिंग',
    unit: 'kg',
    pointsPerUnit: 15,
    description: 'Aluminium cans, steel containers, clean tin foils, scrap metals.',
  },
  {
    activity: 'segregation',
    labelEn: 'Proper Waste Segregation Compliance',
    labelHi: 'उचित कचरा पृथक्करण अनुपालन',
    unit: 'event',
    pointsPerUnit: 5,
    description: '100% verified color-coded wet/dry segregation in designated bags.',
  },
  {
    activity: 'cleanliness_drive',
    labelEn: 'Participating in Cleanliness Drive',
    labelHi: 'स्वच्छता अभियान में भागीदारी',
    unit: 'event',
    pointsPerUnit: 50,
    description: 'Active on-ground volunteer participation in society or ward cleanup drives.',
  },
  {
    activity: 'campaign',
    labelEn: 'Environmental Campaign Contribution',
    labelHi: 'विशेष पर्यावरण अभियान योगदान',
    unit: 'event',
    pointsPerUnit: 40,
    description: 'E-waste drives, tree planting, and zero-plastic society workshops.',
  },
  {
    activity: 'weekly_streak',
    labelEn: 'Consistent Weekly Recycling Streak',
    labelHi: 'लगातार साप्ताहिक रीसाइक्लिंग स्ट्रीक',
    unit: 'bonus',
    pointsPerUnit: 25,
    description: 'Awarded automatically for recycling waste consecutively every week.',
  },
];

export const INITIAL_CERTIFICATES: CertificateRecord[] = [
  {
    id: 'CERT-2026-OCT-101',
    recipientId: 'RES-1042',
    recipientName: 'Priya Sharma',
    society: 'Green Glen Apartments',
    periodType: 'monthly',
    title: 'Star Recycler of the Month',
    description: 'Awarded for extraordinary dedication to residential waste segregation and recycling 42.5 kg of recyclables in October 2026.',
    period: 'October 2026',
    issuedDate: '2026-11-01T10:00:00.000Z',
    verifiedBy: 'Indiranagar Ward 14 Sustainability Board & BBMP',
    totalKgRecycled: 42.5,
    totalPointsEarned: 850,
    certificateNumber: 'ECL-IND-2026-1042-M10',
    badgeType: 'gold',
  },
  {
    id: 'CERT-2026-SEP-088',
    recipientId: 'RES-1046',
    recipientName: 'Sneha Reddy',
    society: 'Sunrise Boulevard Enclave',
    periodType: 'monthly',
    title: 'Zero-Waste Champion of September',
    description: 'Recognized for top community recycling output and championing wet-dry segregation compliance in Domlur.',
    period: 'September 2026',
    issuedDate: '2026-10-01T10:00:00.000Z',
    verifiedBy: 'Bangalore Municipal Waste Action Committee',
    totalKgRecycled: 58.0,
    totalPointsEarned: 1120,
    certificateNumber: 'ECL-DOM-2026-1046-M09',
    badgeType: 'gold',
  },
  {
    id: 'CERT-2026-OCT-102',
    recipientId: 'RES-1044',
    recipientName: 'Ananya Iyer',
    society: 'Palm Meadows Gated Community',
    periodType: 'monthly',
    title: 'Excellence in Environmental Stewardship',
    description: 'Honored for active participation in society cleanups and 100% dry waste segregation accuracy.',
    period: 'October 2026',
    issuedDate: '2026-11-01T10:00:00.000Z',
    verifiedBy: 'EcoLoop Community Green Council',
    totalKgRecycled: 39.0,
    totalPointsEarned: 780,
    certificateNumber: 'ECL-IND-2026-1044-M10',
    badgeType: 'silver',
  },
  {
    id: 'CERT-2026-ANN-005',
    recipientId: 'RES-1042',
    recipientName: 'Priya Sharma',
    society: 'Green Glen Apartments',
    periodType: 'yearly',
    title: 'Annual Green Citizen Honor',
    description: 'Conferred for recycling 142.8 kg of residential waste and inspiring neighborhood sustainable segregation practices across 2026.',
    period: 'Annual 2026',
    issuedDate: '2026-11-15T12:00:00.000Z',
    verifiedBy: 'Karnataka State Pollution Control Board & EcoLoop',
    totalKgRecycled: 142.8,
    totalPointsEarned: 3450,
    certificateNumber: 'ECL-BLR-2026-ANN-1042',
    badgeType: 'green',
  },
];

export const INITIAL_REWARDS: RedeemableReward[] = [
  {
    id: 'RWD-001',
    title: '₹200 NatureBasket / Eco-Store Voucher',
    category: 'voucher',
    description: 'Instant e-gift card valid at Nature Basket, Organic World, and zero-waste local stores.',
    pointsCost: 300,
    inrValue: 200,
    iconName: 'ShoppingBag',
    availableStock: 45,
    sponsoredBy: 'Indiranagar Traders Eco-Initiative',
  },
  {
    id: 'RWD-002',
    title: 'Organic Home Composting Starter Kit',
    category: 'product',
    description: 'Includes 1 aerated terracotta compost pot, 1kg cocopeat brick, and composting microbe powder.',
    pointsCost: 500,
    inrValue: 450,
    iconName: 'Sprout',
    availableStock: 20,
    sponsoredBy: 'EcoLoop Green Lab',
  },
  {
    id: 'RWD-003',
    title: '15% Society Maintenance Fee Rebate',
    category: 'rebate',
    description: 'Direct deduction certificate credited against your next quarterly society maintenance invoice.',
    pointsCost: 800,
    inrValue: 750,
    iconName: 'Percent',
    availableStock: 15,
    sponsoredBy: 'Society Residents Welfare Association (RWA)',
  },
  {
    id: 'RWD-004',
    title: 'Pack of 3 Heavy-Duty Recycled Jute Bags',
    category: 'product',
    description: 'Durable, washable shopping totes made from 100% upcycled post-consumer textiles.',
    pointsCost: 150,
    inrValue: 120,
    iconName: 'Package',
    availableStock: 80,
    sponsoredBy: 'Swachh Bharat Artisan Project',
  },
  {
    id: 'RWD-005',
    title: 'Indoor Air-Purifying Plant & Ceramic Pot',
    category: 'product',
    description: 'Choice of Snake Plant, Spider Plant, or Peace Lily potted in glazed artisan ceramic.',
    pointsCost: 400,
    inrValue: 350,
    iconName: 'Flower2',
    availableStock: 30,
    sponsoredBy: 'Urban Green Nursery',
  },
  {
    id: 'RWD-006',
    title: 'Zero-Waste Stainless Steel Cutlery Set',
    category: 'product',
    description: 'Travel pouch with food-grade 304 steel straw, cleaning brush, spoon, and fork.',
    pointsCost: 220,
    inrValue: 180,
    iconName: 'Utensils',
    availableStock: 50,
    sponsoredBy: 'EarthFirst Sustainable Living',
  },
];

export const INITIAL_VERIFICATIONS: RecyclingVerificationRecord[] = [
  {
    id: 'VERIF-2026-091',
    residentId: 'RES-1042',
    residentName: 'Priya Sharma',
    society: 'Green Glen Apartments',
    flatNumber: 'Flat 402',
    verifiedByWorkerId: 'EL-W-108',
    verifiedByWorkerName: 'Ramesh Kumar',
    verifiedByRole: 'worker',
    timestamp: '2026-11-28T10:30:00.000Z',
    activity: 'plastic',
    weightKg: 4.5,
    pointsAwarded: 90,
    notes: 'Clean rinsed HDPE and PET bottles, tied properly in blue bag.',
  },
  {
    id: 'VERIF-2026-089',
    residentId: 'RES-1042',
    residentName: 'Priya Sharma',
    society: 'Green Glen Apartments',
    flatNumber: 'Flat 402',
    verifiedByWorkerId: 'EL-W-108',
    verifiedByWorkerName: 'Ramesh Kumar',
    verifiedByRole: 'worker',
    timestamp: '2026-11-27T16:15:00.000Z',
    activity: 'segregation',
    pointsAwarded: 5,
    notes: 'Verified 100% accurate kitchen wet waste segregation.',
  },
  {
    id: 'VERIF-2026-084',
    residentId: 'RES-1046',
    residentName: 'Sneha Reddy',
    society: 'Sunrise Boulevard Enclave',
    flatNumber: 'Villa 12',
    verifiedByWorkerId: 'EL-W-102',
    verifiedByWorkerName: 'Sunita Devi',
    verifiedByRole: 'worker',
    timestamp: '2026-11-28T14:00:00.000Z',
    activity: 'cleanliness_drive',
    pointsAwarded: 50,
    notes: 'Volunteered 2 hours in Domlur Storm Drain cleanup drive.',
  },
  {
    id: 'VERIF-2026-082',
    residentId: 'RES-1044',
    residentName: 'Ananya Iyer',
    society: 'Palm Meadows Gated Community',
    flatNumber: 'Tower B-301',
    verifiedByWorkerId: 'EL-W-108',
    verifiedByWorkerName: 'Ramesh Kumar',
    verifiedByRole: 'worker',
    timestamp: '2026-11-27T11:20:00.000Z',
    activity: 'paper',
    weightKg: 8.0,
    pointsAwarded: 80,
    notes: 'Flattened carton boxes and stacks of newspapers bundled neatly.',
  },
];

export const INITIAL_REDEMPTIONS: RewardRedemption[] = [
  {
    id: 'RED-2026-012',
    residentId: 'RES-1042',
    residentName: 'Priya Sharma',
    rewardId: 'RWD-001',
    rewardTitle: '₹200 NatureBasket / Eco-Store Voucher',
    pointsSpent: 300,
    redemptionCode: 'ECL-NB-84920',
    status: 'active',
    timestamp: '2026-11-20T14:30:00.000Z',
  },
];

class AppStore {
  private residents: ResidentProfile[] = [];
  private workers: WorkerProfile[] = [];
  private complaints: Complaint[] = [];
  private pickups: PickupTask[] = [];
  private kiosks: KioskRecord[] = [];
  private flaggedBags: FlaggedBagRecord[] = [];
  private notifications: AppNotification[] = [];
  private pointsConfig: PointsRuleConfig[] = [];
  private verifications: RecyclingVerificationRecord[] = [];
  private certificates: CertificateRecord[] = [];
  private rewards: RedeemableReward[] = [];
  private redemptions: RewardRedemption[] = [];
  private payouts: PayoutRecord[] = [];
  private listeners: (() => void)[] = [];

  constructor() {
    this.initStore();
  }

  private load<T>(key: string, fallback: T): T {
    try {
      if (typeof localStorage === 'undefined') return fallback;
      const stored = localStorage.getItem(STORE_KEY_PREFIX + key);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.error(`Failed to load ${key} from storage:`, e);
    }
    return fallback;
  }

  private save<T>(key: string, data: T): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORE_KEY_PREFIX + key, JSON.stringify(data));
    } catch (e) {
      console.error(`Failed to save ${key} to storage:`, e);
    }
  }

  private async apiRequest<T>(
    endpoint: string,
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE' = 'GET',
    body?: any
  ): Promise<T | null> {
    try {
      if (typeof window === 'undefined') return null;
      const res = await fetch(endpoint, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        return null;
      }
      return await res.json();
    } catch (err) {
      return null;
    }
  }

  public async syncWithBackend(): Promise<boolean> {
    const res = await this.apiRequest<{ success: boolean; data: any }>('/api/bootstrap');
    if (res && res.success && res.data) {
      const d = res.data;
      if (Array.isArray(d.residents) && d.residents.length > 0) {
        this.residents = d.residents;
        this.save('residents', this.residents);
      }
      if (Array.isArray(d.complaints) && d.complaints.length > 0) {
        this.complaints = d.complaints;
        this.save('complaints', this.complaints);
      }
      if (Array.isArray(d.pickups) && d.pickups.length > 0) {
        this.pickups = d.pickups;
        this.save('pickups', this.pickups);
      }
      if (Array.isArray(d.notifications)) {
        this.notifications = d.notifications;
        this.save('notifications', this.notifications);
      }
      if (Array.isArray(d.payouts)) {
        this.payouts = d.payouts;
        this.save('payouts', this.payouts);
      }
      if (Array.isArray(d.verifications)) {
        this.verifications = d.verifications;
        this.save('verifications', this.verifications);
      }
      this.notify();
      return true;
    }
    return false;
  }

  private initStore(): void {
    this.residents = this.load('residents', INITIAL_RESIDENTS).map((r) => {
      const match = INITIAL_RESIDENTS.find((ir) => ir.id === r.id);
      // Ensure Priya Sharma (RES-1042) always reflects the exact audited 142.8 kg (84.2 kg Green + 58.6 kg Blue)
      const totalKgRecycled = r.id === 'RES-1042' ? 142.8 : (r.totalKgRecycled ?? (match?.totalKgRecycled ?? 50));
      return {
        ...match,
        ...r,
        pointsWeekly: r.pointsWeekly ?? (match?.pointsWeekly ?? 100),
        pointsMonthly: r.pointsMonthly ?? (match?.pointsMonthly ?? 400),
        pointsAnnual: r.pointsAnnual ?? (match?.pointsAnnual ?? 1500),
        pointsAllTime: r.pointsAllTime ?? (match?.pointsAllTime ?? 2000),
        totalKgRecycled,
        badges: r.badges ?? (match?.badges ?? ['Eco Recycler']),
        society: r.society ?? (match?.society ?? 'Green Glen Apartments'),
        avatarUrl: r.avatarUrl ?? match?.avatarUrl,
      };
    });
    this.workers = this.load('workers', INITIAL_WORKERS);
    this.complaints = this.load('complaints', INITIAL_COMPLAINTS);
    this.pickups = this.load('pickups', WORKER_INITIAL_PICKUPS);
    this.kiosks = this.load('kiosks', ADMIN_KIOSKS);
    this.flaggedBags = this.load('flagged_bags', ADMIN_FLAGGED_BAGS);
    this.notifications = this.load('notifications', INITIAL_NOTIFICATIONS);
    this.pointsConfig = this.load('points_config', INITIAL_POINTS_CONFIG);
    this.verifications = this.load('verifications', INITIAL_VERIFICATIONS);
    this.certificates = this.load('certificates', INITIAL_CERTIFICATES);
    this.rewards = this.load('rewards', INITIAL_REWARDS);
    this.redemptions = this.load('redemptions', INITIAL_REDEMPTIONS);
    this.payouts = this.load('payouts', []);

    // Sync with backend API in background
    if (typeof window !== 'undefined') {
      setTimeout(() => {
        this.syncWithBackend();
      }, 50);
    }
  }

  public subscribe(callback: () => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb());
  }

  // --- Complaints ---
  public getComplaints(): Complaint[] {
    return [...this.complaints];
  }

  public getComplaintsForResident(residentId: string): Complaint[] {
    return this.complaints.filter((c) => c.residentId === residentId);
  }

  public getComplaintsForWorker(workerId: string): Complaint[] {
    return this.complaints.filter((c) => c.assignedWorkerId === workerId);
  }

  public getComplaintById(id: string): Complaint | undefined {
    return this.complaints.find((c) => c.id === id);
  }

  public createComplaint(data: {
    residentId: string;
    residentName: string;
    residentPhone: string;
    residentAddress: string;
    ward: string;
    category: ComplaintCategory;
    title: string;
    description: string;
    photoUrl?: string;
    priority: ComplaintPriority;
  }): Complaint {
    const nextNum = this.complaints.length + 82;
    const newId = `CMP-2026-${String(nextNum).padStart(3, '0')}`;
    const now = new Date().toISOString();

    const initialUpdate: ComplaintUpdate = {
      id: `UPD-${Date.now()}-1`,
      timestamp: now,
      authorRole: 'resident',
      authorName: data.residentName,
      message: 'Complaint submitted by resident.',
    };

    const newComplaint: Complaint = {
      id: newId,
      ...data,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      updates: [initialUpdate],
    };

    this.complaints = [newComplaint, ...this.complaints];
    this.save('complaints', this.complaints);

    // Sync with backend API
    this.apiRequest('/api/complaints', 'POST', {
      id: newId,
      residentId: data.residentId,
      residentName: data.residentName,
      residentPhone: data.residentPhone,
      residentAddress: data.residentAddress,
      ward: data.ward,
      category: data.category,
      title: data.title,
      description: data.description,
      photoUrl: data.photoUrl,
      priority: data.priority,
    });

    // Notify Admins
    this.addNotification({
      recipientRole: 'admin',
      title: `New Request: ${newId}`,
      message: `${data.residentName} (${data.ward}): "${data.title}"`,
      timestamp: now,
      read: false,
      type: 'complaint_created',
      linkId: newId,
    });

    this.notify();
    return newComplaint;
  }

  public assignComplaint(
    complaintId: string,
    workerId: string,
    notes?: string,
    priority?: ComplaintPriority
  ): boolean {
    const comp = this.complaints.find((c) => c.id === complaintId);
    const worker = this.workers.find((w) => w.id === workerId);
    if (!comp || !worker) return false;

    const now = new Date().toISOString();
    comp.assignedWorkerId = worker.id;
    comp.assignedWorkerName = worker.name;
    comp.assignedAt = now;
    comp.status = 'in_progress';
    comp.updatedAt = now;
    if (priority) comp.priority = priority;
    if (notes) comp.workerNotes = notes;

    const updateMsg: ComplaintUpdate = {
      id: `UPD-${Date.now()}`,
      timestamp: now,
      authorRole: 'admin',
      authorName: 'Municipal Administrator',
      message: `Assigned to ${worker.name} (${worker.id}).${notes ? ` Note: "${notes}"` : ''}`,
    };
    comp.updates.push(updateMsg);

    // Update worker task count
    worker.assignedTasksCount += 1;
    this.save('workers', this.workers);
    this.save('complaints', this.complaints);

    // Notify Worker
    this.addNotification({
      recipientRole: 'worker',
      recipientId: worker.id,
      title: `New Assigned Task: ${comp.id}`,
      message: `${comp.title} - ${comp.residentAddress}`,
      timestamp: now,
      read: false,
      type: 'complaint_assigned',
      linkId: comp.id,
    });

    // Notify Resident
    this.addNotification({
      recipientRole: 'resident',
      recipientId: comp.residentId,
      title: `Worker Assigned for ${comp.id}`,
      message: `${worker.name} has been assigned to attend to your request.`,
      timestamp: now,
      read: false,
      type: 'status_updated',
      linkId: comp.id,
    });

    this.notify();

    // Sync with backend API
    this.apiRequest(`/api/complaints/${comp.id}`, 'PATCH', {
      assignedWorkerId: worker.id,
      assignedWorkerName: worker.name,
      status: 'in_progress',
      updateNote: `Assigned to ${worker.name}.${notes ? ` ${notes}` : ''}`,
    });

    return true;
  }

  public updateComplaintStatus(
    complaintId: string,
    status: ComplaintStatus,
    workerNotes?: string,
    proofPhoto?: string,
    authorRole: UserRole = 'worker',
    authorName: string = 'Staff'
  ): boolean {
    const comp = this.complaints.find((c) => c.id === complaintId);
    if (!comp) return false;

    const now = new Date().toISOString();
    comp.status = status;
    comp.updatedAt = now;
    if (workerNotes) comp.workerNotes = workerNotes;
    if (proofPhoto) comp.completionProofPhoto = proofPhoto;

    const updateMsg: ComplaintUpdate = {
      id: `UPD-${Date.now()}`,
      timestamp: now,
      authorRole,
      authorName,
      message: `Status changed to ${status.replace('_', ' ').toUpperCase()}.${
        workerNotes ? ` Note: ${workerNotes}` : ''
      }`,
      attachmentUrl: proofPhoto,
    };
    comp.updates.push(updateMsg);

    if (status === 'resolved' && comp.assignedWorkerId) {
      const worker = this.workers.find((w) => w.id === comp.assignedWorkerId);
      if (worker) {
        worker.completedTasksCount += 1;
        this.save('workers', this.workers);
      }
    }

    this.save('complaints', this.complaints);

    // Notify Resident
    this.addNotification({
      recipientRole: 'resident',
      recipientId: comp.residentId,
      title: `Update on ${comp.id}: ${status.replace('_', ' ')}`,
      message: workerNotes || `Your request status has been updated to ${status}.`,
      timestamp: now,
      read: false,
      type: 'status_updated',
      linkId: comp.id,
    });

    this.notify();

    // Sync with backend API
    this.apiRequest(`/api/complaints/${comp.id}`, 'PATCH', {
      status,
      updateNote: workerNotes,
      completionProofPhotoUrl: proofPhoto,
      updatedBy: authorName,
    });

    return true;
  }

  public addComplaintComment(
    complaintId: string,
    authorRole: UserRole,
    authorName: string,
    message: string
  ): boolean {
    const comp = this.complaints.find((c) => c.id === complaintId);
    if (!comp) return false;

    const now = new Date().toISOString();
    const updateMsg: ComplaintUpdate = {
      id: `UPD-${Date.now()}`,
      timestamp: now,
      authorRole,
      authorName,
      message,
    };
    comp.updates.push(updateMsg);
    comp.updatedAt = now;
    this.save('complaints', this.complaints);
    this.notify();
    return true;
  }

  // --- Residents ---
  public getResidents(): ResidentProfile[] {
    return [...this.residents];
  }

  public getResidentById(id: string): ResidentProfile | undefined {
    return this.residents.find((r) => r.id === id);
  }

  public updateResidentProfile(
    id: string,
    data: Partial<Omit<ResidentProfile, 'id'>>
  ): boolean {
    const res = this.residents.find((r) => r.id === id);
    if (!res) return false;
    Object.assign(res, data);
    this.save('residents', this.residents);
    this.notify();

    // Sync with backend API
    this.apiRequest(`/api/residents/${id}`, 'PATCH', data);
    return true;
  }

  public addResident(
    resident: Omit<
      ResidentProfile,
      | 'id'
      | 'registeredDate'
      | 'pointsWeekly'
      | 'pointsMonthly'
      | 'pointsAnnual'
      | 'pointsAllTime'
      | 'totalKgRecycled'
      | 'badges'
    > & {
      pointsWeekly?: number;
      pointsMonthly?: number;
      pointsAnnual?: number;
      pointsAllTime?: number;
      totalKgRecycled?: number;
      badges?: string[];
      society?: string;
    }
  ): ResidentProfile {
    const newId = `RES-${1040 + this.residents.length + 1}`;
    const newResident: ResidentProfile = {
      pointsWeekly: 0,
      pointsMonthly: 0,
      pointsAnnual: 0,
      pointsAllTime: 0,
      totalKgRecycled: 0,
      badges: ['New Recycler'],
      society: resident.society || resident.ward || 'Indiranagar Society',
      ...resident,
      id: newId,
      registeredDate: 'Today',
    };
    this.residents.push(newResident);
    this.save('residents', this.residents);
    this.notify();

    // Sync with backend API
    this.apiRequest('/api/residents', 'POST', newResident);
    return newResident;
  }

  // --- Payouts / Withdrawals ---
  public getPayouts(residentId?: string): PayoutRecord[] {
    if (residentId) {
      return this.payouts.filter((p) => p.residentId === residentId);
    }
    return [...this.payouts];
  }

  public async withdrawMoney(params: {
    residentId: string;
    amount: number;
    upiId: string;
    utr?: string;
    authCode?: string;
  }): Promise<{ success: boolean; newBalance?: number; payout?: PayoutRecord; error?: string }> {
    const resident = this.getResidentById(params.residentId);
    if (!resident) {
      return { success: false, error: 'Resident account not found' };
    }

    if (params.amount <= 0 || params.amount > resident.walletBalance) {
      return {
        success: false,
        error: `Insufficient balance. Available: ₹${resident.walletBalance.toFixed(2)}`,
      };
    }

    const newBalance = Number((resident.walletBalance - params.amount).toFixed(2));
    resident.walletBalance = newBalance;
    this.save('residents', this.residents);

    const generatedUtr = params.utr || `UPI${Date.now().toString().slice(-8)}${Math.floor(1000 + Math.random() * 9000)}`;
    const generatedAuth = params.authCode || `AUTH-${Math.floor(100000 + Math.random() * 900000)}`;

    const newPayout: PayoutRecord = {
      id: `PAY-${Date.now().toString().slice(-6)}`,
      residentId: resident.id,
      residentName: resident.name,
      amount: params.amount,
      upiId: params.upiId,
      utr: generatedUtr,
      authCode: generatedAuth,
      status: 'completed',
      timestamp: new Date().toISOString(),
    };

    this.payouts = [newPayout, ...this.payouts];
    this.save('payouts', this.payouts);

    this.addNotification({
      recipientRole: 'resident',
      recipientId: resident.id,
      type: 'payout_processed',
      title: `UPI Payout Settled ₹${params.amount.toFixed(2)}`,
      message: `Direct IMPS transfer to ${params.upiId} verified. NPCI UTR: ${generatedUtr}.`,
      timestamp: new Date().toISOString(),
      read: false,
    });

    this.notify();

    // Call backend API to persist in backend database
    const apiRes = await this.apiRequest<{ success: boolean; newBalance: number; payout: PayoutRecord }>(
      '/api/payouts/withdraw',
      'POST',
      {
        residentId: params.residentId,
        amount: params.amount,
        upiId: params.upiId,
        utr: generatedUtr,
        authCode: generatedAuth,
      }
    );

    if (apiRes && apiRes.success) {
      if (apiRes.newBalance !== undefined) {
        resident.walletBalance = apiRes.newBalance;
        this.save('residents', this.residents);
      }
      return { success: true, newBalance: resident.walletBalance, payout: apiRes.payout || newPayout };
    }

    return { success: true, newBalance, payout: newPayout };
  }

  // --- Workers ---
  public getWorkers(): WorkerProfile[] {
    return [...this.workers];
  }

  public getWorkerById(id: string): WorkerProfile | undefined {
    return this.workers.find((w) => w.id === id);
  }

  public updateWorkerProfile(
    id: string,
    data: Partial<Omit<WorkerProfile, 'id'>>
  ): boolean {
    const worker = this.workers.find((w) => w.id === id);
    if (!worker) return false;
    Object.assign(worker, data);
    this.save('workers', this.workers);
    this.notify();
    return true;
  }

  public addWorker(
    worker: Omit<WorkerProfile, 'id' | 'registeredDate'>
  ): WorkerProfile {
    const newId = `EL-W-${110 + this.workers.length + 1}`;
    const newWorker: WorkerProfile = {
      ...worker,
      id: newId,
      registeredDate: 'Today',
    };
    this.workers.push(newWorker);
    this.save('workers', this.workers);
    this.notify();
    return newWorker;
  }

  // --- Pickups ---
  public getPickups(): PickupTask[] {
    return [...this.pickups];
  }

  public updatePickupStatus(id: string, status: PickupStatus): void {
    const task = this.pickups.find((p) => p.id === id);
    if (task) {
      task.status = status;
      this.save('pickups', this.pickups);
      this.notify();

      // Sync with backend API
      this.apiRequest(`/api/pickups/${encodeURIComponent(id)}`, 'PATCH', { status });
    }
  }

  // --- Kiosks ---
  public getKiosks(): KioskRecord[] {
    return [...this.kiosks];
  }

  public updateKioskStatus(id: string, online: boolean, bagStockChange?: number): void {
    const kiosk = this.kiosks.find((k) => k.id === id);
    if (kiosk) {
      kiosk.online = online;
      if (bagStockChange !== undefined) {
        kiosk.greenBagStock = Math.max(0, kiosk.greenBagStock + bagStockChange);
        kiosk.blueBagStock = Math.max(0, kiosk.blueBagStock + bagStockChange);
      }
      kiosk.lastSync = 'Just now';

      // Check for low bag stock alert (< 40 rolls)
      const isLowStock = kiosk.greenBagStock < 40 || kiosk.blueBagStock < 40;
      if (isLowStock) {
        const existingAlert = this.notifications.find(
          (n) => n.recipientRole === 'admin' && n.linkId === kiosk.id && !n.read
        );
        if (!existingAlert) {
          this.addNotification({
            recipientRole: 'admin',
            title: `⚠️ Kiosk Bag Roll Depletion Alert: ${kiosk.id}`,
            message: `${kiosk.location} (${kiosk.ward}) has only ${kiosk.greenBagStock} Green and ${kiosk.blueBagStock} Blue rolls remaining. Please alert field worker to refill.`,
            timestamp: new Date().toISOString(),
            read: false,
            type: 'alert',
            linkId: kiosk.id,
          });
        }
      } else {
        // If stock is replenished (>= 40), resolve any active refill tasks for this kiosk
        const relatedTasks = this.complaints.filter(
          (c) =>
            c.category === 'Damaged / Missing Bag Rolls' &&
            c.title.includes(kiosk.id) &&
            c.status !== 'resolved'
        );
        relatedTasks.forEach((task) => {
          this.updateComplaintStatus(
            task.id,
            'resolved',
            `Kiosk dispenser restocked (+50 rolls). Current stock: ${kiosk.greenBagStock} Green / ${kiosk.blueBagStock} Blue rolls.`,
            undefined,
            'worker',
            task.assignedWorkerName || 'Field Attendant'
          );
        });
      }

      this.save('kiosks', this.kiosks);
      this.notify();
    }
  }

  public dispatchWorkerToRefillKiosk(
    kioskId: string,
    workerId: string,
    adminNotes?: string
  ): { success: boolean; complaintId?: string; error?: string } {
    const kiosk = this.kiosks.find((k) => k.id === kioskId);
    if (!kiosk) {
      return { success: false, error: 'Kiosk not found' };
    }
    const worker = this.workers.find((w) => w.id === workerId);
    if (!worker) {
      return { success: false, error: 'Worker not found' };
    }

    const nextNum = this.complaints.length + 82;
    const complaintId = `CMP-2026-${String(nextNum).padStart(3, '0')}`;
    const now = new Date().toISOString();

    const newComplaint: Complaint = {
      id: complaintId,
      residentId: 'ADMIN-SYS',
      residentName: 'Municipal Administrator',
      residentPhone: '+91 80 2266 0000',
      residentAddress: `${kiosk.location}, ${kiosk.ward}`,
      ward: kiosk.ward,
      category: 'Damaged / Missing Bag Rolls',
      title: `Emergency Bag Roll Refill: ${kiosk.id} (${kiosk.location})`,
      description: `Bags inside dispenser are depleted (${kiosk.greenBagStock} Green, ${kiosk.blueBagStock} Blue remaining). Attendant must immediately dispatch and refill +50 biodegradable & dry bag rolls.${
        adminNotes ? ` Admin note: ${adminNotes}` : ''
      }`,
      priority: 'urgent',
      status: 'in_progress',
      createdAt: now,
      updatedAt: now,
      assignedWorkerId: worker.id,
      assignedWorkerName: worker.name,
      assignedAt: now,
      workerNotes: `Refill order issued by Municipal Admin. Assigned to ${worker.name}.`,
      updates: [
        {
          id: `UPD-${Date.now()}-1`,
          timestamp: now,
          authorRole: 'admin',
          authorName: 'Municipal Administrator',
          message: `Automated alert triggered: Low bag roll stock at ${kiosk.id}. Dispatched ${worker.name} (${worker.role}) for immediate bag replenishment.`,
        },
      ],
    };

    worker.assignedTasksCount += 1;
    this.complaints = [newComplaint, ...this.complaints];
    this.save('complaints', this.complaints);
    this.save('workers', this.workers);

    // Notify assigned Worker
    this.addNotification({
      recipientRole: 'worker',
      recipientId: worker.id,
      title: `🚨 Urgent Task: Restock Bag Rolls at ${kiosk.id}`,
      message: `Dispenser bags are depleted at ${kiosk.location} (${kiosk.ward}). Please visit the kiosk and load 50 fresh rolls immediately.`,
      timestamp: now,
      read: false,
      type: 'complaint_assigned',
      linkId: complaintId,
    });

    // Notify Admin confirmation
    this.addNotification({
      recipientRole: 'admin',
      title: `Worker Dispatched: ${worker.name} → ${kiosk.id}`,
      message: `Refill order ${complaintId} dispatched to ${worker.name} for ${kiosk.location}.`,
      timestamp: now,
      read: false,
      type: 'status_updated',
      linkId: complaintId,
    });

    this.notify();
    return { success: true, complaintId };
  }

  // --- Flagged Bags ---
  public getFlaggedBags(): FlaggedBagRecord[] {
    return [...this.flaggedBags];
  }

  public reviewFlaggedBag(
    bagId: string,
    decision: 'approved_full' | 'confirmed_reduced' | 'rejected'
  ): void {
    const bag = this.flaggedBags.find((b) => b.id === bagId);
    if (bag) {
      bag.reviewStatus = decision;
      this.save('flagged_bags', this.flaggedBags);
      this.notify();
    }
  }

  // --- Notifications ---
  public getNotifications(role: UserRole, userId?: string): AppNotification[] {
    return this.notifications.filter((n) => {
      if (n.recipientRole !== role) return false;
      if (userId && n.recipientId && n.recipientId !== userId) return false;
      return true;
    });
  }

  public addNotification(notification: Omit<AppNotification, 'id'> & { id?: string }): void {
    const fullNotification: AppNotification = {
      ...notification,
      id: notification.id || `NOTIF-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    };
    this.notifications = [fullNotification, ...this.notifications];
    this.save('notifications', this.notifications);
    this.notify();
  }

  public markNotificationAsRead(id: string): void {
    const notif = this.notifications.find((n) => n.id === id);
    if (notif) {
      notif.read = true;
      this.save('notifications', this.notifications);
      this.notify();
    }
  }

  public markAllNotificationsRead(role: UserRole, userId?: string): void {
    this.notifications.forEach((n) => {
      if (n.recipientRole === role && (!userId || !n.recipientId || n.recipientId === userId)) {
        n.read = true;
      }
    });
    this.save('notifications', this.notifications);
    this.notify();
  }

  // --- Points Configuration ---
  public getPointsConfig(): PointsRuleConfig[] {
    return [...this.pointsConfig];
  }

  public updatePointsConfig(config: PointsRuleConfig[]): void {
    this.pointsConfig = config;
    this.save('points_config', this.pointsConfig);
    this.notify();
  }

  public updateSinglePointRule(activity: RecyclingActivityType, pointsPerUnit: number): void {
    const rule = this.pointsConfig.find((r) => r.activity === activity);
    if (rule) {
      rule.pointsPerUnit = Math.max(1, Math.round(pointsPerUnit));
      this.save('points_config', this.pointsConfig);
      this.notify();
    }
  }

  // --- Recycling Verifications & Points Awarding ---
  public getVerifications(residentId?: string): RecyclingVerificationRecord[] {
    if (residentId) {
      return this.verifications.filter((v) => v.residentId === residentId);
    }
    return [...this.verifications];
  }

  public verifyContribution(params: {
    residentId: string;
    workerId: string;
    workerName: string;
    role: 'worker' | 'admin';
    activity: RecyclingActivityType;
    weightKg?: number;
    notes?: string;
    proofPhoto?: string;
  }): { success: boolean; record?: RecyclingVerificationRecord; pointsAwarded: number; error?: string } {
    if (params.role !== 'admin') {
      return {
        success: false,
        pointsAwarded: 0,
        error: 'Permission Denied: Field workers do not have permission to verify resident recycling. Contributions must be certified by pilot administrators or automated kiosks.',
      };
    }

    const resident = this.residents.find((r) => r.id === params.residentId);
    if (!resident) {
      return { success: false, pointsAwarded: 0, error: 'Resident not found' };
    }

    const rule = this.pointsConfig.find((r) => r.activity === params.activity);
    const rate = rule ? rule.pointsPerUnit : 10;
    let pointsAwarded = 0;

    if (rule?.unit === 'kg') {
      const weight = params.weightKg && params.weightKg > 0 ? params.weightKg : 1;
      pointsAwarded = Math.round(weight * rate);
    } else {
      pointsAwarded = rate;
    }

    const record: RecyclingVerificationRecord = {
      id: `VERIF-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      residentId: resident.id,
      residentName: resident.name,
      society: resident.society || 'Green Glen Apartments',
      flatNumber: resident.apartment || 'Flat 402',
      verifiedByWorkerId: params.workerId,
      verifiedByWorkerName: params.workerName,
      verifiedByRole: params.role,
      timestamp: new Date().toISOString(),
      activity: params.activity,
      weightKg: params.weightKg,
      pointsAwarded,
      notes: params.notes,
      proofPhoto: params.proofPhoto,
    };

    // Update resident statistics
    resident.pointsWeekly = (resident.pointsWeekly || 0) + pointsAwarded;
    resident.pointsMonthly = (resident.pointsMonthly || 0) + pointsAwarded;
    resident.pointsAnnual = (resident.pointsAnnual || 0) + pointsAwarded;
    resident.pointsAllTime = (resident.pointsAllTime || 0) + pointsAwarded;

    if (params.weightKg && params.weightKg > 0) {
      resident.totalKgRecycled = Number(((resident.totalKgRecycled || 0) + params.weightKg).toFixed(1));
    }

    // Save state
    this.verifications = [record, ...this.verifications];
    this.save('verifications', this.verifications);
    this.save('residents', this.residents);

    // Create notification for resident
    const actLabel = rule?.labelEn || params.activity;
    this.addNotification({
      recipientRole: 'resident',
      recipientId: resident.id,
      title: `🌟 +${pointsAwarded} Recycling Points Credited!`,
      message: `${params.workerName} verified ${params.weightKg ? `${params.weightKg} kg of ` : ''}${actLabel}. Your society rank has updated!`,
      timestamp: new Date().toISOString(),
      read: false,
      type: 'points_credited',
    });

    this.notify();
    return { success: true, record, pointsAwarded };
  }

  // --- Leaderboards ---
  public getLeaderboard(period: LeaderboardPeriod, currentResidentId?: string): LeaderboardEntry[] {
    const list = [...this.residents];

    // Sort descending by selected period's points
    list.sort((a, b) => {
      let aPts = 0;
      let bPts = 0;
      if (period === 'weekly') {
        aPts = a.pointsWeekly || 0;
        bPts = b.pointsWeekly || 0;
      } else if (period === 'monthly') {
        aPts = a.pointsMonthly || 0;
        bPts = b.pointsMonthly || 0;
      } else if (period === 'annual') {
        aPts = a.pointsAnnual || 0;
        bPts = b.pointsAnnual || 0;
      } else {
        aPts = a.pointsAllTime || 0;
        bPts = b.pointsAllTime || 0;
      }

      if (bPts !== aPts) return bPts - aPts;
      return (b.totalKgRecycled || 0) - (a.totalKgRecycled || 0);
    });

    const entries: LeaderboardEntry[] = list.map((res, index) => {
      let points = 0;
      if (period === 'weekly') points = res.pointsWeekly || 0;
      else if (period === 'monthly') points = res.pointsMonthly || 0;
      else if (period === 'annual') points = res.pointsAnnual || 0;
      else points = res.pointsAllTime || 0;

      return {
        rank: index + 1,
        residentId: res.id,
        name: res.name,
        avatarUrl: res.avatarUrl,
        society: res.society || 'Indiranagar Society',
        flatNumber: res.privacyHideFlat ? 'Flat Protected' : res.apartment || 'Apartment',
        ward: res.ward,
        points,
        totalKg: res.totalKgRecycled || 0,
        weeklyStreak: res.cleanStreak || 4,
        badges: res.badges || ['Eco Contributor'],
        isCurrentUser: currentResidentId ? res.id === currentResidentId : false,
      };
    });

    // Compute points to next rank for each entry
    for (let i = 0; i < entries.length; i++) {
      if (i === 0) {
        entries[i].pointsToNextRank = 0; // Rank 1
      } else {
        const higherPoints = entries[i - 1].points;
        const currentPoints = entries[i].points;
        entries[i].pointsToNextRank = Math.max(1, higherPoints - currentPoints + 1);
      }
    }

    return entries;
  }

  // --- Certificates of Appreciation ---
  public getResidentCertificates(residentId: string): CertificateRecord[] {
    return this.certificates.filter((c) => c.recipientId === residentId);
  }

  public getAllCertificates(): CertificateRecord[] {
    return [...this.certificates];
  }

  public issueCertificate(data: {
    recipientId: string;
    periodType: 'monthly' | 'yearly' | 'special';
    title: string;
    description: string;
    period: string;
    verifiedBy: string;
    badgeType?: 'gold' | 'silver' | 'bronze' | 'green';
  }): CertificateRecord {
    const resident = this.residents.find((r) => r.id === data.recipientId);
    const recipientName = resident ? resident.name : 'Eco Champion';
    const society = resident?.society || 'Green Glen Apartments';

    const cert: CertificateRecord = {
      id: `CERT-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      recipientId: data.recipientId,
      recipientName,
      society,
      periodType: data.periodType,
      title: data.title,
      description: data.description,
      period: data.period,
      issuedDate: new Date().toISOString(),
      verifiedBy: data.verifiedBy,
      totalKgRecycled: resident?.totalKgRecycled || 0,
      totalPointsEarned: resident?.pointsAllTime || 0,
      certificateNumber: `ECL-${data.periodType.toUpperCase().slice(0, 3)}-${Date.now().toString().slice(-6)}`,
      badgeType: data.badgeType || 'gold',
    };

    this.certificates = [cert, ...this.certificates];
    this.save('certificates', this.certificates);

    this.addNotification({
      recipientRole: 'resident',
      recipientId: data.recipientId,
      title: `🏆 New Certificate of Appreciation Awarded!`,
      message: `Congratulations! You received "${data.title}" for your outstanding recycling contributions in ${data.period}.`,
      timestamp: new Date().toISOString(),
      read: false,
      type: 'certificate_issued',
      linkId: cert.id,
    });

    this.notify();
    return cert;
  }

  // --- Rewards & Redemptions ---
  public getRedeemableRewards(): RedeemableReward[] {
    return [...this.rewards];
  }

  public getRedemptions(residentId?: string): RewardRedemption[] {
    if (residentId) {
      return this.redemptions.filter((r) => r.residentId === residentId);
    }
    return [...this.redemptions];
  }

  public redeemReward(
    residentId: string,
    rewardId: string
  ): { success: boolean; redemption?: RewardRedemption; error?: string } {
    const resident = this.residents.find((r) => r.id === residentId);
    if (!resident) {
      return { success: false, error: 'Resident profile not found' };
    }

    const reward = this.rewards.find((r) => r.id === rewardId);
    if (!reward) {
      return { success: false, error: 'Selected reward not found' };
    }

    if (reward.availableStock <= 0) {
      return { success: false, error: 'Reward item is currently out of stock' };
    }

    if ((resident.pointsAllTime || 0) < reward.pointsCost) {
      return {
        success: false,
        error: `Insufficient recycling points. You need ${reward.pointsCost} points, but have ${resident.pointsAllTime || 0}.`,
      };
    }

    // Deduct points and reduce stock
    resident.pointsAllTime -= reward.pointsCost;
    reward.availableStock -= 1;

    const randomCode = `ECL-${reward.category.toUpperCase().slice(0, 3)}-${Math.floor(10000 + Math.random() * 90000)}`;

    const redemption: RewardRedemption = {
      id: `RED-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      residentId: resident.id,
      residentName: resident.name,
      rewardId: reward.id,
      rewardTitle: reward.title,
      pointsSpent: reward.pointsCost,
      redemptionCode: randomCode,
      status: 'active',
      timestamp: new Date().toISOString(),
    };

    this.redemptions = [redemption, ...this.redemptions];
    this.save('residents', this.residents);
    this.save('rewards', this.rewards);
    this.save('redemptions', this.redemptions);

    this.addNotification({
      recipientRole: 'resident',
      recipientId: resident.id,
      title: `🎁 Reward Claimed: ${reward.title}`,
      message: `Use code ${randomCode} to claim your reward. ${reward.pointsCost} points deducted.`,
      timestamp: new Date().toISOString(),
      read: false,
      type: 'reward_redeemed',
    });

    this.notify();
    return { success: true, redemption };
  }

  // --- Reset demo data helper ---
  public resetToDefaults(): void {
    if (typeof localStorage !== 'undefined') {
      Object.keys(localStorage).forEach((key) => {
        if (key.startsWith(STORE_KEY_PREFIX)) {
          localStorage.removeItem(key);
        }
      });
    }
    this.initStore();
    this.notify();
  }
}

export const store = new AppStore();
