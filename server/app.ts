import express, { Request, Response } from 'express';
import { backendDb } from './db';

const app = express();

// Body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// CORS & Security headers for API
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// ================= HEALTH =================
app.get('/api/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'EcoLoop Municipal API',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// ================= BOOTSTRAP / FULL STATE =================
app.get('/api/bootstrap', (req: Request, res: Response) => {
  try {
    const data = backendDb.getAll();
    res.json({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(500).json({ success: false, error: 'Failed to bootstrap data' });
  }
});

// ================= RESIDENTS (USER MANAGEMENT) =================
// GET all residents
app.get('/api/residents', (req: Request, res: Response) => {
  try {
    const residents = backendDb.getResidents();
    res.json({ success: true, residents });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch residents' });
  }
});

// GET resident by ID
app.get('/api/residents/:id', (req: Request, res: Response) => {
  const resident = backendDb.getResidentById(req.params.id);
  if (!resident) {
    return res.status(404).json({ success: false, error: 'Resident not found' });
  }
  res.json({ success: true, resident });
});

// POST add new resident (New User Add)
app.post('/api/residents', (req: Request, res: Response) => {
  try {
    const {
      name,
      username,
      phone,
      email,
      address,
      ward,
      apartment,
      society,
      privacyHideFlat,
    } = req.body;
    if (!name || !phone) {
      return res.status(400).json({
        success: false,
        error: 'Resident name and phone number are required.',
      });
    }

    const created = backendDb.addResident({
      name,
      username,
      phone,
      email,
      address,
      ward,
      apartment,
      society,
      privacyHideFlat,
    });

    res.status(201).json({
      success: true,
      resident: created,
      message: `Resident ${created.name} (${created.id}) created successfully.`,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to create resident.' });
  }
});

// PATCH update resident profile
app.patch('/api/residents/:id', (req: Request, res: Response) => {
  try {
    const updated = backendDb.updateResident(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Resident not found' });
    }
    res.json({ success: true, resident: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to update resident.' });
  }
});

// ================= COMPLAINTS (NEW COMPLAINT FILED & UPDATES) =================
// GET complaints
app.get('/api/complaints', (req: Request, res: Response) => {
  try {
    let complaints = backendDb.getComplaints();
    const { residentId, workerId, status } = req.query;

    if (residentId) {
      complaints = complaints.filter((c) => c.residentId === residentId);
    }
    if (workerId) {
      complaints = complaints.filter((c) => c.assignedWorkerId === workerId);
    }
    if (status) {
      complaints = complaints.filter((c) => c.status === status);
    }

    res.json({ success: true, complaints });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch complaints' });
  }
});

// POST file new complaint
app.post('/api/complaints', (req: Request, res: Response) => {
  try {
    const {
      residentId,
      residentName,
      residentPhone,
      residentAddress,
      ward,
      category,
      title,
      description,
      photoUrl,
      priority,
    } = req.body;

    if (!title || !description || !residentId) {
      return res.status(400).json({
        success: false,
        error: 'Title, description, and resident ID are required to file a complaint.',
      });
    }

    const complaint = backendDb.createComplaint({
      residentId,
      residentName: residentName || 'Resident',
      residentPhone: residentPhone || '+91 90000 00000',
      residentAddress: residentAddress || 'Indiranagar',
      ward: ward || 'Ward 14',
      category: category || 'Kiosk Machine Offline / Full',
      title,
      description,
      photoUrl,
      priority: priority || 'medium',
    });

    res.status(201).json({
      success: true,
      complaint,
      message: `Complaint ${complaint.id} logged into dispatch system.`,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to file complaint' });
  }
});

// PATCH update complaint (Assign worker, update status, resolve, add notes)
app.patch('/api/complaints/:id', (req: Request, res: Response) => {
  try {
    const updated = backendDb.updateComplaint(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Complaint not found.' });
    }
    res.json({
      success: true,
      complaint: updated,
      message: `Complaint ${updated.id} status updated to ${updated.status}.`,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to update complaint' });
  }
});

// ================= PAYOUTS / MONEY WITHDRAW =================
// POST money withdraw
app.post('/api/payouts/withdraw', (req: Request, res: Response) => {
  try {
    const { residentId, amount, upiId, utr, authCode } = req.body;

    if (!residentId || !amount || !upiId) {
      return res.status(400).json({
        success: false,
        error: 'residentId, amount, and upiId are required for UPI withdrawal.',
      });
    }

    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Withdrawal amount must be a positive number.',
      });
    }

    const result = backendDb.processWithdrawal({
      residentId,
      amount: numAmount,
      upiId,
      utr,
      authCode,
    });

    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json({
      success: true,
      newBalance: result.newBalance,
      payout: result.payout,
      message: `₹${numAmount.toFixed(2)} transferred to ${upiId}. UTR: ${result.payout?.utr}`,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to process UPI withdrawal' });
  }
});

// GET payouts list
app.get('/api/payouts', (req: Request, res: Response) => {
  try {
    const residentId = req.query.residentId as string | undefined;
    const payouts = backendDb.getPayouts(residentId);
    res.json({ success: true, payouts });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch payouts' });
  }
});

// ================= WORKER PICKUPS =================
app.get('/api/pickups', (req: Request, res: Response) => {
  try {
    const pickups = backendDb.getPickups();
    res.json({ success: true, pickups });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch pickups' });
  }
});

app.patch('/api/pickups/:id', (req: Request, res: Response) => {
  try {
    const updated = backendDb.updatePickup(req.params.id, req.body);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Pickup task not found.' });
    }
    res.json({ success: true, pickup: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to update pickup task.' });
  }
});

// ================= NOTIFICATIONS =================
app.get('/api/notifications', (req: Request, res: Response) => {
  try {
    const { role, residentId } = req.query;
    const notifications = backendDb.getNotifications(role as string, residentId as string);
    res.json({ success: true, notifications });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch notifications' });
  }
});

app.patch('/api/notifications/:id/read', (req: Request, res: Response) => {
  const ok = backendDb.markNotificationAsRead(req.params.id);
  if (!ok) {
    return res.status(404).json({ success: false, error: 'Notification not found' });
  }
  res.json({ success: true, message: 'Notification marked as read' });
});

export default app;
