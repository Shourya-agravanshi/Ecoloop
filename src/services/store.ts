import type {
  AppNotification,
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintUpdate,
  FlaggedBagRecord,
  KioskRecord,
  PickupStatus,
  PickupTask,
  ResidentProfile,
  UserRole,
  WorkerProfile,
} from '../types';
import {
  ADMIN_FLAGGED_BAGS,
  ADMIN_KIOSKS,
  WORKER_INITIAL_PICKUPS,
} from '../data/mockData';

const STORE_KEY_PREFIX = 'ecoloop_store_';

const INITIAL_RESIDENTS: ResidentProfile[] = [
  {
    id: 'RES-1042',
    name: 'Priya Sharma',
    username: 'user',
    phone: '+91 98450 12345',
    email: 'priya.sharma@example.com',
    address: 'Flat 402, Green Glen Apartments, 12th Main',
    ward: 'Ward 14 (Indiranagar)',
    apartment: 'Green Glen Apt 402',
    totalDeposits: 28,
    cleanStreak: 12,
    walletBalance: 1485.5,
    lifetimeEarnings: 6840.0,
    status: 'active',
    registeredDate: '15 Aug 2026',
  },
  {
    id: 'RES-1043',
    name: 'Rajesh Patel',
    username: 'rpatel',
    phone: '+91 98765 11223',
    email: 'rajesh.patel@gmail.com',
    address: '#45, 6th Cross, CMH Road',
    ward: 'Ward 14 (Indiranagar)',
    apartment: 'Patel Villa',
    totalDeposits: 19,
    cleanStreak: 8,
    walletBalance: 820.0,
    lifetimeEarnings: 4210.0,
    status: 'active',
    registeredDate: '01 Sep 2026',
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
    totalDeposits: 34,
    cleanStreak: 21,
    walletBalance: 2150.0,
    lifetimeEarnings: 8900.0,
    status: 'active',
    registeredDate: '10 Jul 2026',
  },
  {
    id: 'RES-1045',
    name: 'Vikram Malhotra',
    username: 'vmalhotra',
    phone: '+91 98112 33445',
    email: 'v.malhotra@yahoo.co.in',
    address: '#112, 100ft Road, Opp Cafe Coffee Day',
    ward: 'Ward 14 (Indiranagar)',
    apartment: 'Malhotra Enclave',
    totalDeposits: 14,
    cleanStreak: 4,
    walletBalance: 540.0,
    lifetimeEarnings: 3100.0,
    status: 'active',
    registeredDate: '22 Sep 2026',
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
    totalDeposits: 42,
    cleanStreak: 18,
    walletBalance: 2680.0,
    lifetimeEarnings: 11450.0,
    status: 'active',
    registeredDate: '02 Jun 2026',
  },
];

const INITIAL_WORKERS: WorkerProfile[] = [
  {
    id: 'EL-W-108',
    name: 'Ramesh Kumar',
    username: 'worker',
    phone: '+91 98765 43210',
    email: 'ramesh.k@ecoloop.org',
    role: 'Collection Partner',
    zone: 'Indiranagar Zone (Ward 14)',
    rating: 4.9,
    status: 'active',
    assignedTasksCount: 4,
    completedTasksCount: 148,
    weeklyCommission: 2140,
    registeredDate: '01 Jun 2026',
  },
  {
    id: 'EL-W-102',
    name: 'Sunita Devi',
    username: 'sunitad',
    phone: '+91 98451 90812',
    email: 'sunita.d@ecoloop.org',
    role: 'Kiosk Attendant',
    zone: 'CMH Road Hub',
    rating: 4.8,
    status: 'active',
    assignedTasksCount: 2,
    completedTasksCount: 112,
    weeklyCommission: 1980,
    registeredDate: '15 Jun 2026',
  },
  {
    id: 'EL-W-115',
    name: 'Manjunath B',
    username: 'manjub',
    phone: '+91 99800 23145',
    email: 'manjunath.b@ecoloop.org',
    role: 'Material Handler',
    zone: 'Domlur MRF Centre',
    rating: 4.7,
    status: 'active',
    assignedTasksCount: 1,
    completedTasksCount: 95,
    weeklyCommission: 1750,
    registeredDate: '10 Jul 2026',
  },
];

const INITIAL_COMPLAINTS: Complaint[] = [
  {
    id: 'CMP-2026-081',
    residentId: 'RES-1042',
    residentName: 'Priya Sharma',
    residentPhone: '+91 98450 12345',
    residentAddress: 'Flat 402, Green Glen Apartments, 12th Main',
    ward: 'Ward 14 (Indiranagar)',
    category: 'Missed Doorstep Pickup',
    title: 'Morning dry bag pickup missed on 28 Nov',
    description:
      'Our scheduled morning 8:30 AM collection for 2 blue recyclable bags was missed. The bags are tagged and kept outside door 402.',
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

const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'NOTIF-1',
    recipientRole: 'resident',
    recipientId: 'RES-1042',
    title: 'Worker Dispatched for Complaint CMP-2026-081',
    message: 'Ramesh Kumar (EL-W-108) is in transit to Green Glen Apartments for your doorstep pickup.',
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
    message: 'Doorstep pickup at Flat 402 Green Glen Apartments (Priya Sharma).',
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
];

class AppStore {
  private residents: ResidentProfile[] = [];
  private workers: WorkerProfile[] = [];
  private complaints: Complaint[] = [];
  private pickups: PickupTask[] = [];
  private kiosks: KioskRecord[] = [];
  private flaggedBags: FlaggedBagRecord[] = [];
  private notifications: AppNotification[] = [];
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

  private initStore(): void {
    this.residents = this.load('residents', INITIAL_RESIDENTS);
    this.workers = this.load('workers', INITIAL_WORKERS);
    this.complaints = this.load('complaints', INITIAL_COMPLAINTS);
    this.pickups = this.load('pickups', WORKER_INITIAL_PICKUPS);
    this.kiosks = this.load('kiosks', ADMIN_KIOSKS);
    this.flaggedBags = this.load('flagged_bags', ADMIN_FLAGGED_BAGS);
    this.notifications = this.load('notifications', INITIAL_NOTIFICATIONS);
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
    return true;
  }

  public addResident(
    resident: Omit<ResidentProfile, 'id' | 'registeredDate'>
  ): ResidentProfile {
    const newId = `RES-${1040 + this.residents.length + 1}`;
    const newResident: ResidentProfile = {
      ...resident,
      id: newId,
      registeredDate: 'Today',
    };
    this.residents.push(newResident);
    this.save('residents', this.residents);
    this.notify();
    return newResident;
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
      this.save('kiosks', this.kiosks);
      this.notify();
    }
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
