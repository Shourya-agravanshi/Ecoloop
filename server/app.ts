import crypto from 'node:crypto';
import express, { NextFunction, Request, Response } from 'express';
import type { AuthUser, LeaderboardPeriod, UserRole, WithdrawalStatus } from '../src/types.js';
import {
  AiServiceError,
  buildStructuredBagAnalysis,
  defaultGeminiVisionAnalyzer,
  parseAndValidateImageDataUrl,
  type RawVisionDetection,
  type VisionAnalyzerFn,
} from './aiVision.js';
import { backendDb as defaultDb, BackendDatabase } from './db.js';
import { eventHub } from './events.js';
import { isFirebaseAdminConfigured, verifyFirebaseIdToken } from './firebaseAdmin.js';

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  sessionToken?: string;
}

const GATEWAY_WEBHOOK_SECRET = process.env.PAYOUT_GATEWAY_SECRET || 'ecoloop-dev-npci-gateway-secret';

export function createApp(
  db: BackendDatabase = defaultDb,
  options?: { visionAnalyzer?: VisionAnalyzerFn }
) {
  const app = express();
  const visionAnalyzer = options?.visionAnalyzer || defaultGeminiVisionAnalyzer;

  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));

  // Prevent stale API caching across proxies, CDNs, desktop & mobile browsers
  // AND synchronize Cloud Firestore state on serverless cold starts / flush writes before response
  app.use('/api', async (req, res, next) => {
    res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.header(
      'Access-Control-Allow-Headers',
      'Origin, X-Requested-With, Content-Type, Accept, Authorization, Idempotency-Key, X-Gateway-Signature, X-EcoLoop-Device-Secret, X-EcoLoop-Device-Signature'
    );
    res.header('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.header('Pragma', 'no-cache');
    res.header('Expires', '0');

    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }

    if (db.hasRemoteFirestore()) {
      try {
        await db.syncFromRemoteIfNeeded();
      } catch (err) {
        console.warn('[EcoLoop API] Remote Firestore sync warning:', err);
      }
      const origJson = res.json.bind(res);
      res.json = ((body: unknown) => {
        void db
          .flushRemote()
          .then(() => origJson(body))
          .catch(() => origJson(body));
        return res;
      }) as Response['json'];
    }

    next();
  });

  function extractToken(req: Request): string {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    if (typeof req.query.token === 'string' && req.query.token.trim()) {
      return req.query.token.trim();
    }
    return '';
  }

  async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    const token = extractToken(req);
    const validated = db.validateSession(token);
    if (validated) {
      req.user = validated.user;
      req.sessionToken = validated.token;
      return next();
    }

    // Verify Firebase Authentication ID token when issued via Firebase Auth
    if (token && token.includes('.')) {
      const decoded = await verifyFirebaseIdToken(token);
      if (decoded) {
        const fbUser = db.resolveAuthUserFromFirebase({
          uid: decoded.uid,
          email: decoded.email,
          role: typeof decoded.role === 'string' ? decoded.role : undefined,
          ecoUserId: typeof decoded.ecoUserId === 'string' ? decoded.ecoUserId : undefined,
        });
        if (fbUser) {
          req.user = { ...fbUser, token };
          req.sessionToken = token;
          return next();
        }
      }
    }

    return res.status(401).json({
      success: false,
      code: 'UNAUTHORIZED',
      error: 'Authentication required. Your session is missing or expired.',
    });
  }

  const recentApiFailuresBySource = new Map<string, number[]>();

  function trackSuspiciousTraffic(sourceKey: string, endpoint: string, user?: AuthUser) {
    const now = Date.now();
    const windowMs = 60 * 1000;
    const prev = (recentApiFailuresBySource.get(sourceKey) || []).filter((t) => now - t < windowMs);
    prev.push(now);
    recentApiFailuresBySource.set(sourceKey, prev);

    const cfg = db.getSecurityConfigSnapshot();
    const burstThreshold = Math.max(5, cfg?.abnormalApiBurstThreshold || 25);
    if (prev.length === burstThreshold) {
      db.recordBackendSecurityEvent({
        threatType: 'suspicious_api_traffic',
        severity: 'warning',
        source: 'network_monitor',
        description: `Repeated abnormal/unauthorized requests (${prev.length} within 60s) from source '${sourceKey}'.`,
        evidenceLog: `source=${sourceKey} | endpoint=${endpoint} | countIn60s=${prev.length} | actor=${user?.username || 'anonymous'}`,
        actorId: user?.id,
        actorName: user?.name,
      });
    }
  }

  function requireRole(...roles: UserRole[]) {
    return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      if (!req.user) {
        return res.status(401).json({ success: false, code: 'UNAUTHORIZED', error: 'Unauthorized' });
      }
      if (!roles.includes(req.user.role)) {
        const sourceIp = String(req.ip || req.headers['x-forwarded-for'] || 'unknown');
        const isConfigAttempt =
          req.originalUrl.includes('config') || req.originalUrl.includes('scoring');
        db.recordBackendSecurityEvent({
          threatType: isConfigAttempt ? 'unauthorized_config_change' : 'unauthorized_access',
          severity: 'critical',
          source: 'backend_security',
          description: `Unauthorized role '${req.user.role}' (${req.user.username}) attempted ${req.method} ${req.originalUrl}.`,
          evidenceLog: `endpoint=${req.originalUrl} | method=${req.method} | userId=${req.user.id} | role=${req.user.role} | sourceIp=${sourceIp}`,
          actorId: req.user.id,
          actorName: req.user.name,
        });
        trackSuspiciousTraffic(`${req.user.id}:${sourceIp}`, req.originalUrl, req.user);
        return res.status(403).json({
          success: false,
          code: 'FORBIDDEN',
          error: `Permission Denied: Role '${req.user.role}' is not authorized for this operation.`,
        });
      }
      next();
    };
  }

  // ================= HEALTH =================
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'EcoLoop Municipal API',
      storageMode: db.storageMode,
      revision: db.getRevision(),
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  });

  // ================= AUTHENTICATION & SESSIONS =================
  app.get('/api/auth/rate-limit', (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'client';
    const rate = db.getRateLimitStatus(`ip:${ip}`);
    res.json({
      success: true,
      firebaseAuthEnabled: isFirebaseAdminConfigured(),
      ...rate,
    });
  });

  app.post('/api/auth/resolve-identifier', (req: Request, res: Response) => {
    const identifier = String(req.body?.identifier || '').trim();
    if (!identifier) {
      return res.status(400).json({ success: false, error: 'Identifier required.' });
    }
    const found = db.resolveLoginEmail(identifier);
    if (!found) {
      return res.status(404).json({ success: false, error: 'Account identifier not found.' });
    }
    res.json({
      success: true,
      email: found.email,
      role: found.role,
    });
  });

  app.post('/api/auth/firebase-session', async (req: Request, res: Response) => {
    const idToken = String(req.body?.idToken || '').trim();
    const expectedRole = req.body?.expectedRole as UserRole | undefined;
    if (!idToken) {
      return res.status(400).json({ success: false, error: 'Firebase idToken is required.' });
    }
    const decoded = await verifyFirebaseIdToken(idToken);
    if (!decoded) {
      return res.status(401).json({ success: false, error: 'Invalid or expired Firebase token.' });
    }
    const fbUser = db.resolveAuthUserFromFirebase({
      uid: decoded.uid,
      email: decoded.email,
      role: typeof decoded.role === 'string' ? decoded.role : undefined,
      ecoUserId: typeof decoded.ecoUserId === 'string' ? decoded.ecoUserId : undefined,
    });
    if (!fbUser) {
      return res.status(403).json({
        success: false,
        error: 'No active EcoLoop account is linked to this Firebase user.',
      });
    }
    if (expectedRole && fbUser.role !== expectedRole) {
      return res.status(403).json({
        success: false,
        error: `Access Denied: Account '${fbUser.username}' is registered as a ${fbUser.role}, not ${expectedRole}.`,
      });
    }
    res.json({
      success: true,
      user: { ...fbUser, token: idToken },
      token: idToken,
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { username, password, expectedRole, deviceInfo } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({
        success: false,
        error: 'Username and password are required.',
      });
    }

    const ip = req.ip || req.socket.remoteAddress || 'client';
    const rateKey = `ip:${ip}`;
    const result = db.login({
      username: String(username),
      password: String(password),
      expectedRole,
      deviceInfo: deviceInfo || req.headers['user-agent'] || 'Web Browser',
      rateKey,
    });

    if (!result.success) {
      const status = result.isLocked ? 429 : 401;
      return res.status(status).json(result);
    }

    res.json({
      success: true,
      user: result.user,
      token: result.token,
      refreshToken: result.refreshToken,
      expiresAt: result.expiresAt,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const activeSessions = db.getUserSessions(req.user!.id);
    res.json({
      success: true,
      user: req.user,
      activeDeviceCount: activeSessions.length,
      revision: db.getRevision(),
    });
  });

  app.post('/api/auth/refresh', (req: Request, res: Response) => {
    const { refreshToken } = req.body || {};
    if (!refreshToken) {
      return res.status(400).json({ success: false, error: 'refreshToken is required.' });
    }
    const result = db.refreshSession(String(refreshToken));
    if (!result.success) {
      return res.status(401).json(result);
    }
    res.json(result);
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    db.logoutSession(req.sessionToken!);
    res.json({ success: true, message: 'Logged out of current device session.' });
  });

  app.get('/api/auth/sessions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const sessions = db.getUserSessions(req.user!.id);
    res.json({ success: true, sessions });
  });

  // ================= REAL-TIME SSE STREAM & SYNC =================
  app.get('/api/events/stream', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const clientId = eventHub.registerClient(req.user!.id, req.user!.role, res);
    // Emit initial sync metadata
    res.write(
      `event: sync\ndata: ${JSON.stringify({
        eventId: `init_${Date.now()}`,
        eventType: 'connected',
        revision: db.getRevision(),
        timestamp: new Date().toISOString(),
      })}\n\n`
    );

    req.on('close', () => {
      eventHub.removeClient(clientId);
    });
  });

  app.get('/api/sync/version', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      revision: db.getRevision(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/bootstrap', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = db.getBootstrapForUser(req.user!);
      res.json({
        success: true,
        data,
        revision: data.revision,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(500).json({ success: false, error: 'Failed to bootstrap state.' });
    }
  });

  // ================= RESIDENTS =================
  app.get('/api/residents', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.user!.role === 'worker') {
      return res.status(403).json({ success: false, error: 'Forbidden for worker role.' });
    }
    const snap = db.getBootstrapForUser(req.user!);
    res.json({ success: true, residents: snap.residents, revision: snap.revision });
  });

  app.get('/api/residents/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.user!.role !== 'admin' && req.user!.id !== req.params.id) {
      return res.status(403).json({
        success: false,
        error: 'Access Denied: You can only view your own resident profile.',
      });
    }
    const resident = db.getResidentById(req.params.id);
    if (!resident) {
      return res.status(404).json({ success: false, error: 'Resident not found.' });
    }
    res.json({ success: true, resident, revision: db.getRevision() });
  });

  app.post('/api/residents', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const { name, username, phone, email, address, ward, apartment, society, privacyHideFlat } =
      req.body || {};
    if (!name || !phone) {
      return res.status(400).json({
        success: false,
        error: 'Resident name and phone number are required.',
      });
    }
    try {
      const created = db.addResident({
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
        revision: db.getRevision(),
        message: `Resident ${created.name} (${created.id}) created successfully.`,
      });
    } catch (err: any) {
      res.status(409).json({
        success: false,
        error: err?.message?.includes('UNIQUE')
          ? 'A resident with that username or ID already exists.'
          : 'Failed to create resident.',
      });
    }
  });

  app.patch('/api/residents/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.user!.role !== 'admin' && req.user!.id !== req.params.id) {
      return res.status(403).json({
        success: false,
        error: 'Access Denied: You cannot modify another resident profile.',
      });
    }
    const updated = db.updateResidentProfile(req.params.id, req.body || {}, req.user!.role);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Resident not found.' });
    }
    res.json({ success: true, resident: updated, revision: db.getRevision() });
  });

  // ================= WORKERS =================
  app.get('/api/workers', requireAuth, requireRole('admin', 'worker'), (req: AuthenticatedRequest, res: Response) => {
    const workers = db.getWorkers();
    const scoped =
      req.user!.role === 'admin' ? workers : workers.filter((w) => w.id === req.user!.id);
    res.json({ success: true, workers: scoped, revision: db.getRevision() });
  });

  app.post('/api/workers', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const { name, phone, username, email, role, zone, monthlyStipend } = req.body || {};
    if (!name || !phone) {
      return res.status(400).json({ success: false, error: 'Worker name and phone are required.' });
    }
    try {
      const created = db.addWorker({ name, phone, username, email, role, zone, monthlyStipend });
      res.status(201).json({ success: true, worker: created, revision: db.getRevision() });
    } catch (err: any) {
      res.status(409).json({
        success: false,
        error: err?.message?.includes('UNIQUE')
          ? 'Worker username already exists.'
          : 'Failed to register worker.',
      });
    }
  });

  // ================= WALLET, WITHDRAWALS & AUDIT LEDGER =================
  app.post('/api/payouts/withdraw', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body || {};
    const targetResidentId = String(body.residentId || req.user!.id);

    if (req.user!.role !== 'resident' || req.user!.id !== targetResidentId) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        error: 'Access Denied: Only the authenticated resident owner can withdraw from their wallet.',
      });
    }

    const amount = Number(body.amount);
    const upiId = String(body.upiId || '');
    const idempotencyKey =
      (req.headers['idempotency-key'] as string | undefined) ||
      (typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined);

    if (!upiId) {
      return res.status(400).json({ success: false, error: 'UPI ID is required.' });
    }

    const result = db.requestWithdrawal({
      residentId: targetResidentId,
      amount,
      upiId,
      idempotencyKey,
      actorId: req.user!.id,
      actorRole: req.user!.role,
    });

    if (!result.success) {
      const status =
        result.code === 'INSUFFICIENT_BALANCE' || result.code === 'CONCURRENCY_CONFLICT' ? 409 : 400;
      return res.status(status).json(result);
    }

    res.status(result.deduplicated ? 200 : 201).json({
      success: true,
      deduplicated: Boolean(result.deduplicated),
      newBalance: result.newBalance,
      reservedBalance: result.reservedBalance,
      payout: result.payout,
      transaction: result.transaction,
      revision: db.getRevision(),
      message: result.deduplicated
        ? `Duplicate request safely ignored. Existing withdrawal ${result.payout?.id} returned.`
        : `Withdrawal request ${result.payout?.id} submitted & ₹${amount.toFixed(2)} reserved safely.`,
    });
  });

  app.get('/api/payouts', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.user!.role === 'worker') {
      return res.status(403).json({ success: false, error: 'Forbidden for worker role.' });
    }

    const requestedResidentId =
      typeof req.query.residentId === 'string' ? req.query.residentId : undefined;

    if (req.user!.role === 'resident') {
      if (requestedResidentId && requestedResidentId !== req.user!.id) {
        return res.status(403).json({
          success: false,
          error: 'Access Denied: Cannot view another resident’s withdrawals.',
        });
      }
      const payouts = db.getPayouts(req.user!.id);
      return res.json({ success: true, payouts, revision: db.getRevision() });
    }

    const payouts = db.getPayouts(requestedResidentId);
    res.json({ success: true, payouts, revision: db.getRevision() });
  });

  app.get('/api/payouts/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const payout = db.getPayoutById(req.params.id);
    if (!payout) {
      return res.status(404).json({ success: false, error: 'Withdrawal record not found.' });
    }
    if (req.user!.role !== 'admin' && payout.residentId !== req.user!.id) {
      return res.status(403).json({ success: false, error: 'Access Denied.' });
    }
    res.json({ success: true, payout, revision: db.getRevision() });
  });

  app.get('/api/transactions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (req.user!.role === 'worker') {
      return res.status(403).json({ success: false, error: 'Forbidden for worker role.' });
    }
    const requestedResidentId =
      typeof req.query.residentId === 'string' ? req.query.residentId : undefined;

    if (req.user!.role === 'resident') {
      if (requestedResidentId && requestedResidentId !== req.user!.id) {
        return res.status(403).json({
          success: false,
          error: 'Access Denied: Cannot access another user’s financial audit ledger.',
        });
      }
      return res.json({
        success: true,
        transactions: db.getWalletTransactions(req.user!.id),
        revision: db.getRevision(),
      });
    }

    res.json({
      success: true,
      transactions: db.getWalletTransactions(requestedResidentId),
      revision: db.getRevision(),
    });
  });

  function handleAdminWithdrawalTransition(targetStatus: WithdrawalStatus, requireReason = false) {
    return (req: AuthenticatedRequest, res: Response) => {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : undefined;
      if (requireReason && !reason) {
        return res.status(400).json({
          success: false,
          error: `A mandatory reason is required to mark withdrawal as '${targetStatus}'.`,
        });
      }

      const result = db.transitionWithdrawalStatus({
        payoutId: req.params.id,
        targetStatus,
        actorId: req.user!.id,
        actorRole: 'admin',
        actorName: req.user!.name,
        reason,
        gatewayUtr: req.body?.utr,
      });

      if (!result.success) {
        const status = result.code === 'NOT_FOUND' ? 404 : 409;
        return res.status(status).json(result);
      }

      res.json({
        success: true,
        payout: result.payout,
        newBalance: result.newBalance,
        reservedBalance: result.reservedBalance,
        revision: db.getRevision(),
      });
    };
  }

  app.post(
    '/api/payouts/:id/approve',
    requireAuth,
    requireRole('admin'),
    handleAdminWithdrawalTransition('approved')
  );
  app.post(
    '/api/payouts/:id/process',
    requireAuth,
    requireRole('admin'),
    handleAdminWithdrawalTransition('processing')
  );
  app.post(
    '/api/payouts/:id/complete',
    requireAuth,
    requireRole('admin'),
    handleAdminWithdrawalTransition('completed')
  );
  app.post(
    '/api/payouts/:id/reject',
    requireAuth,
    requireRole('admin'),
    handleAdminWithdrawalTransition('rejected', true)
  );
  app.post(
    '/api/payouts/:id/fail',
    requireAuth,
    requireRole('admin'),
    handleAdminWithdrawalTransition('failed', true)
  );

  // Payment Gateway Callback / Webhook verification
  app.post('/api/payouts/:id/webhook', (req: Request, res: Response) => {
    const signature = req.headers['x-gateway-signature'] as string | undefined;
    const expectedSig = crypto
      .createHmac('sha256', GATEWAY_WEBHOOK_SECRET)
      .update(`${req.params.id}:${req.body?.status || ''}:${req.body?.utr || ''}`)
      .digest('hex');

    if (!signature || signature !== expectedSig) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or missing gateway webhook signature.',
      });
    }

    const status = req.body?.status as WithdrawalStatus;
    if (status !== 'completed' && status !== 'failed' && status !== 'processing') {
      return res.status(400).json({ success: false, error: 'Unsupported gateway callback status.' });
    }

    const result = db.transitionWithdrawalStatus({
      payoutId: req.params.id,
      targetStatus: status,
      actorId: 'NPCI-GATEWAY',
      actorRole: 'gateway',
      actorName: 'NPCI IMPS Switch',
      reason: req.body?.reason || `Verified gateway callback: ${status}`,
      gatewayUtr: req.body?.utr,
    });

    if (!result.success) {
      return res.status(result.code === 'NOT_FOUND' ? 404 : 409).json(result);
    }

    res.json({ success: true, payout: result.payout, revision: db.getRevision() });
  });

  app.post('/api/admin/wallet/adjust', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const { residentId, amountDelta, reason, idempotencyKey } = req.body || {};
    const result = db.adjustResidentWalletByAdmin({
      residentId: String(residentId || ''),
      amountDelta: Number(amountDelta),
      adminId: req.user!.id,
      adminName: req.user!.name,
      reason: String(reason || ''),
      idempotencyKey:
        (req.headers['idempotency-key'] as string | undefined) || idempotencyKey,
    });

    if (!result.success) {
      return res.status(400).json(result);
    }
    res.json({ ...result, revision: db.getRevision() });
  });

  // ================= COMPLAINTS =================
  app.get('/api/complaints', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const snap = db.getBootstrapForUser(req.user!);
    let complaints = snap.complaints;
    const { status } = req.query;
    if (typeof status === 'string' && status) {
      complaints = complaints.filter((c) => c.status === status);
    }
    res.json({ success: true, complaints, revision: snap.revision });
  });

  app.post('/api/complaints', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body || {};
    const residentId =
      req.user!.role === 'resident' ? req.user!.id : String(body.residentId || '');
    if (!body.title || !body.description || !residentId) {
      return res.status(400).json({
        success: false,
        error: 'Title, description, and residentId are required.',
      });
    }

    const resProfile = db.getResidentById(residentId);
    const complaint = db.createComplaint({
      residentId,
      residentName: resProfile?.name || body.residentName || req.user!.name,
      residentPhone: resProfile?.phone || body.residentPhone || '+91 90000 00000',
      residentAddress: resProfile?.address || body.residentAddress || 'Indiranagar',
      ward: resProfile?.ward || body.ward || 'Ward 14',
      category: body.category || 'Kiosk Machine Offline / Full',
      title: String(body.title),
      description: String(body.description),
      photoUrl: body.photoUrl,
      priority: body.priority || 'medium',
      idempotencyKey:
        (req.headers['idempotency-key'] as string | undefined) || body.idempotencyKey,
    });

    res.status(201).json({
      success: true,
      complaint,
      revision: db.getRevision(),
    });
  });

  app.patch('/api/complaints/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const existing = db.getComplaintById(req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Complaint not found.' });
    }

    if (req.user!.role === 'resident' && existing.residentId !== req.user!.id) {
      return res.status(403).json({ success: false, error: 'Access Denied.' });
    }
    if (req.user!.role === 'worker' && existing.assignedWorkerId !== req.user!.id) {
      return res.status(403).json({
        success: false,
        error: 'Access Denied: Task is not assigned to you.',
      });
    }

    const body = req.body || {};
    // Residents cannot self-resolve or assign workers
    const sanitizedUpdates =
      req.user!.role === 'resident'
        ? { updateNote: body.updateNote, updatedBy: req.user!.name, authorRole: 'resident' as UserRole, commentOnly: true }
        : {
            ...body,
            updatedBy: body.updatedBy || req.user!.name,
            authorRole: req.user!.role,
          };

    const updated = db.updateComplaint(req.params.id, sanitizedUpdates);
    res.json({ success: true, complaint: updated, revision: db.getRevision() });
  });

  // ================= KIOSKS & PICKUPS & FLAGGED BAGS =================
  app.get('/api/kiosks', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    res.json({ success: true, kiosks: db.getKiosks(), revision: db.getRevision() });
  });

  app.patch('/api/kiosks/:id', requireAuth, requireRole('admin', 'worker'), (req: AuthenticatedRequest, res: Response) => {
    if (db.isMachineControlRestricted(req.params.id)) {
      db.recordBackendSecurityEvent({
        machineId: req.params.id,
        threatType: 'restricted_control_attempt',
        severity: 'critical',
        source: 'backend_security',
        description: `Remote control modification on Machine #${req.params.id} was blocked because remote controls are restricted pending manual inspection.`,
        evidenceLog: `endpoint=${req.originalUrl} | actor=${req.user!.id} (${req.user!.role}) | status=MACHINE_CONTROL_RESTRICTED`,
        actorId: req.user!.id,
        actorName: req.user!.name,
      });
      return res.status(409).json({
        success: false,
        code: 'MACHINE_CONTROL_RESTRICTED',
        error: `Machine #${req.params.id} remote controls are restricted due to an active security/inspection hold. Clear manual inspection from Machine Security & Alerts first.`,
      });
    }

    const updated = db.updateKioskStatus(req.params.id, {
      online: req.body?.online,
      bagStockChange: req.body?.bagStockChange,
      binFillPct: req.body?.binFillPct,
      workerName: req.user!.name,
    });
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Kiosk not found.' });
    }
    res.json({ success: true, kiosk: updated, revision: db.getRevision() });
  });

  app.post('/api/kiosks/:id/refill-dispatch', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const { workerId, adminNotes } = req.body || {};
    const result = db.dispatchWorkerToRefillKiosk({
      kioskId: req.params.id,
      workerId: String(workerId || ''),
      adminNotes,
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.status(201).json({ ...result, revision: db.getRevision() });
  });

  app.patch('/api/pickups/:id', requireAuth, requireRole('admin', 'worker'), (req: AuthenticatedRequest, res: Response) => {
    const updated = db.updatePickup(req.params.id, req.body?.status);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Pickup task not found.' });
    }
    res.json({ success: true, pickup: updated, revision: db.getRevision() });
  });

  app.patch('/api/flagged-bags/:id/review', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const updated = db.reviewFlaggedBag(req.params.id, req.body?.decision);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Flagged bag not found.' });
    }
    res.json({ success: true, bag: updated, revision: db.getRevision() });
  });

  // ================= AI VISION BAG PURITY ANALYSIS & RECLASSIFICATION =================
  app.post('/api/ai/analyze-bag', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body || {};
    const bagColor = body.bagColor === 'green' ? 'green' : body.bagColor === 'blue' ? 'blue' : null;
    if (!bagColor) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_BAG_COLOR',
        error: "bagColor must be 'green' or 'blue'.",
      });
    }

    const imgCheck = parseAndValidateImageDataUrl({
      imageData: body.imageData,
      mimeType: body.mimeType,
    });
    if (imgCheck.ok === false) {
      return res.status(400).json({
        success: false,
        code: imgCheck.code,
        error: imgCheck.error,
      });
    }

    const rawWeight =
      body.measuredWeightKg !== undefined && body.measuredWeightKg !== null && body.measuredWeightKg !== ''
        ? Number(body.measuredWeightKg)
        : null;
    if (rawWeight !== null && (!Number.isFinite(rawWeight) || rawWeight <= 0 || rawWeight > 100)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_WEIGHT',
        error: 'Measured weight must be between 0.01 and 100 kg.',
      });
    }

    const rewardConfig = db.getRewardConfig();

    try {
      const visionOut = await visionAnalyzer({
        imageBase64: imgCheck.base64,
        mimeType: imgCheck.mimeType,
        bagColor,
        rewardConfig,
      });

      if (!visionOut.rawItems || visionOut.rawItems.length === 0) {
        return res.status(422).json({
          success: false,
          code: 'NO_WASTE_DETECTED',
          error:
            visionOut.advisoryNote ||
            'AI could not clearly identify distinguishable waste objects in this photograph. Please capture a brighter, clearer photo of the open waste bag.',
        });
      }

      const analysis = buildStructuredBagAnalysis({
        bagColor,
        measuredWeightKg: rawWeight,
        mimeType: imgCheck.mimeType,
        vision: visionOut,
        rewardConfig,
      });

      res.json({
        success: true,
        analysis,
        rewardConfig,
        revision: db.getRevision(),
      });
    } catch (err: any) {
      if (err instanceof AiServiceError) {
        return res.status(err.statusCode).json({
          success: false,
          code: err.code,
          error: err.message,
        });
      }
      return res.status(502).json({
        success: false,
        code: 'AI_ANALYSIS_FAILED',
        error: err?.message || 'AI image analysis failed unexpectedly. Please try again.',
      });
    }
  });

  app.post('/api/ai/reclassify', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const body = req.body || {};
    const bagColor = body.bagColor === 'green' ? 'green' : body.bagColor === 'blue' ? 'blue' : null;
    if (!bagColor || !Array.isArray(body.detectedItems) || body.detectedItems.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Valid bagColor and non-empty detectedItems array are required.',
      });
    }

    const rawWeight =
      body.measuredWeightKg !== undefined && body.measuredWeightKg !== null && body.measuredWeightKg !== ''
        ? Number(body.measuredWeightKg)
        : null;
    if (rawWeight !== null && (!Number.isFinite(rawWeight) || rawWeight <= 0 || rawWeight > 100)) {
      return res.status(400).json({
        success: false,
        error: 'Measured weight must be between 0.01 and 100 kg.',
      });
    }

    const rawItems: RawVisionDetection[] = body.detectedItems.map((it: any) => ({
      nameEn: String(it.nameEn || 'Waste Item'),
      nameHi: String(it.nameHi || it.nameEn || 'कचरा'),
      materialType: ['organic', 'plastic', 'paper', 'cardboard', 'metal', 'glass', 'other'].includes(
        String(it.materialCategory || it.materialType)
      )
        ? (String(it.materialCategory || it.materialType) as RawVisionDetection['materialType'])
        : 'other',
      confidencePct: Number(it.confidencePct || 80),
      estimatedSharePct: Number(it.estimatedSharePct || 100 / body.detectedItems.length),
      segmentRegion: typeof it.segmentRegion === 'string' ? it.segmentRegion : undefined,
    }));

    const analysis = buildStructuredBagAnalysis({
      bagColor,
      measuredWeightKg: rawWeight,
      mimeType: String(body.imageMimeType || 'image/jpeg'),
      vision: {
        modelUsed: String(body.modelUsed || 'gemini-2.5-flash'),
        provider: ['gemini', 'ollama', 'test_adapter'].includes(String(body.provider))
          ? body.provider
          : 'gemini',
        rawItems,
      },
      rewardConfig: db.getRewardConfig(),
    });

    res.json({
      success: true,
      analysis,
      revision: db.getRevision(),
    });
  });

  // ================= RECYCLING BAGS & REWARD CONFIGURATION =================
  app.get('/api/bags', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      bags: db.getBagsForUser(req.user!),
      revision: db.getRevision(),
    });
  });

  app.post(
    '/api/bags',
    requireAuth,
    requireRole('resident', 'worker', 'admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const requestedResidentId = req.body?.residentId ? String(req.body.residentId) : req.user!.id;
      if (req.user!.role === 'resident' && requestedResidentId !== req.user!.id) {
        return res.status(403).json({
          success: false,
          error: 'Residents may only submit bags for their own account.',
        });
      }

      const idempotencyKey =
        (req.headers['idempotency-key'] as string | undefined) || req.body?.idempotencyKey;

      const result = db.submitRecyclingBag({
        residentId: requestedResidentId,
        bagColor: req.body?.bagColor === 'blue' ? 'blue' : 'green',
        wasteCategory: req.body?.wasteCategory,
        submittedWeightKg: Number(req.body?.submittedWeightKg),
        kioskName: req.body?.kioskName ? String(req.body.kioskName) : undefined,
        idempotencyKey,
        aiAnalysisId: typeof req.body?.aiAnalysisId === 'string' ? req.body.aiAnalysisId : undefined,
        aiEstimatedPurityPct:
          req.body?.aiEstimatedPurityPct !== undefined
            ? Number(req.body.aiEstimatedPurityPct)
            : undefined,
        aiConfidencePct:
          req.body?.aiConfidencePct !== undefined ? Number(req.body.aiConfidencePct) : undefined,
        aiDetectedItems: Array.isArray(req.body?.aiDetectedItems)
          ? req.body.aiDetectedItems
          : undefined,
        aiModelUsed: typeof req.body?.aiModelUsed === 'string' ? req.body.aiModelUsed : undefined,
        isWeightVerifiedByScale: Boolean(req.body?.isWeightVerifiedByScale),
        verificationNotes:
          typeof req.body?.verificationNotes === 'string' ? req.body.verificationNotes : undefined,
        verificationPhoto:
          typeof req.body?.verificationPhoto === 'string' ? req.body.verificationPhoto : undefined,
      });

      if (!result.success) {
        return res.status(400).json(result);
      }

      res.status(result.deduplicated ? 200 : 201).json({
        ...result,
        revision: db.getRevision(),
      });
    }
  );

  app.post(
    '/api/bags/:id/verify',
    requireAuth,
    requireRole('worker', 'admin'),
    (req: AuthenticatedRequest, res: Response) => {
      // Workers and callers cannot override purityPct, reward amounts, or wallet balances;
      // only physical weight & material inputs are forwarded to the server calculator.
      const body = req.body || {};
      const result = db.verifyRecyclingBag({
        bagId: req.params.id,
        measuredWeightKg:
          body.measuredWeightKg !== undefined ? Number(body.measuredWeightKg) : undefined,
        acceptedWeightKg:
          body.acceptedWeightKg !== undefined ? Number(body.acceptedWeightKg) : undefined,
        rejectedWeightKg:
          body.rejectedWeightKg !== undefined ? Number(body.rejectedWeightKg) : undefined,
        wasteCategory: body.wasteCategory,
        notes: typeof body.notes === 'string' ? body.notes : undefined,
        verificationPhoto:
          typeof body.verificationPhoto === 'string' ? body.verificationPhoto : undefined,
        rejectBag: Boolean(body.rejectBag),
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
      });

      if (!result.success) {
        const status = result.error?.includes('not found') ? 404 : 400;
        return res.status(status).json(result);
      }

      res.json({
        ...result,
        revision: db.getRevision(),
      });
    }
  );

  app.get('/api/reward-config', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      rewardConfig: db.getRewardConfig(),
      revision: db.getRevision(),
    });
  });

  app.patch(
    '/api/reward-config',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const result = db.updateRewardConfig(req.body || {}, req.user!.id);
      if (!result.success) {
        return res.status(400).json(result);
      }
      res.json({
        ...result,
        revision: db.getRevision(),
      });
    }
  );

  // ================= GAMIFICATION: LEADERBOARD, SCORING, POINTS, VERIFICATIONS, CERTIFICATES, REWARDS =================
  app.get('/api/leaderboard', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const rawPeriod = String(req.query.period || 'weekly');
    const validPeriods: LeaderboardPeriod[] = ['weekly', 'monthly', 'annual', 'all_time'];
    const period: LeaderboardPeriod = (validPeriods as string[]).includes(rawPeriod)
      ? (rawPeriod as LeaderboardPeriod)
      : 'weekly';

    const entries = db.getLeaderboard(
      period,
      req.user!.role === 'resident' ? req.user!.id : undefined,
      req.user!.role !== 'admin'
    );
    res.json({
      success: true,
      period,
      entries,
      scoringConfig: db.getScoringConfig(),
      revision: db.getRevision(),
    });
  });

  app.get('/api/scoring-config', requireAuth, (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      scoringConfig: db.getScoringConfig(),
      revision: db.getRevision(),
    });
  });

  app.patch(
    '/api/scoring-config',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const result = db.updateScoringConfig(req.body || {}, req.user!.id);
      if (!result.success) {
        return res.status(400).json(result);
      }
      res.json({
        ...result,
        revision: db.getRevision(),
      });
    }
  );

  app.post(
    '/api/points/adjust',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const { residentId, pointsDelta, reason, idempotencyKey } = req.body || {};
      const result = db.adjustResidentPointsByAdmin({
        residentId: String(residentId || ''),
        pointsDelta: Number(pointsDelta),
        reason: String(reason || ''),
        actorId: req.user!.id,
        actorName: req.user!.name,
        idempotencyKey:
          (req.headers['idempotency-key'] as string | undefined) || idempotencyKey,
      });
      if (!result.success) {
        return res.status(400).json(result);
      }
      res.status(201).json({ ...result, revision: db.getRevision() });
    }
  );

  app.post(
    '/api/points/recalculate',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const { residentId, reason } = req.body || {};
      const result = db.recalculatePointsAudit({
        residentId: residentId ? String(residentId) : undefined,
        reason: String(reason || ''),
        actorId: req.user!.id,
        actorName: req.user!.name,
      });
      if (!result.success) {
        return res.status(400).json(result);
      }
      res.json({ ...result, revision: db.getRevision() });
    }
  );

  app.patch('/api/points-config/:activity', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const pointsPerUnit = Number(req.body?.pointsPerUnit);
    if (!Number.isFinite(pointsPerUnit) || pointsPerUnit <= 0) {
      return res.status(400).json({ success: false, error: 'Valid positive pointsPerUnit required.' });
    }
    const pointsConfig = db.updateSinglePointRule(req.params.activity as any, pointsPerUnit);
    res.json({ success: true, pointsConfig, revision: db.getRevision() });
  });

  app.post('/api/verifications', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const result = db.verifyContribution({
      residentId: req.body?.residentId,
      workerId: req.body?.workerId || req.user!.id,
      workerName: req.body?.workerName || req.user!.name,
      role: 'admin',
      activity: req.body?.activity,
      weightKg: req.body?.weightKg ? Number(req.body.weightKg) : undefined,
      notes: req.body?.notes,
      proofPhoto: req.body?.proofPhoto,
      idempotencyKey:
        (req.headers['idempotency-key'] as string | undefined) || req.body?.idempotencyKey,
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.status(201).json({ ...result, revision: db.getRevision() });
  });

  app.post('/api/certificates', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const cert = db.issueCertificate(req.body || {});
    if (!cert) {
      return res.status(404).json({ success: false, error: 'Recipient resident not found.' });
    }
    res.status(201).json({ success: true, certificate: cert, revision: db.getRevision() });
  });

  app.post('/api/redemptions', requireAuth, requireRole('resident'), (req: AuthenticatedRequest, res: Response) => {
    const targetResidentId = String(req.body?.residentId || req.user!.id);
    if (targetResidentId !== req.user!.id) {
      return res.status(403).json({ success: false, error: 'Access Denied.' });
    }
    const result = db.redeemReward({
      residentId: req.user!.id,
      rewardId: String(req.body?.rewardId || ''),
      idempotencyKey:
        (req.headers['idempotency-key'] as string | undefined) || req.body?.idempotencyKey,
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    res.status(201).json({ ...result, revision: db.getRevision() });
  });

  // ================= NOTIFICATIONS =================
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const notifications = db.getNotifications(req.user!.role, req.user!.id);
    res.json({ success: true, notifications, revision: db.getRevision() });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const ok = db.markNotificationAsRead(req.params.id, req.user!);
    if (!ok) {
      return res.status(404).json({ success: false, error: 'Notification not found or access denied.' });
    }
    res.json({ success: true, revision: db.getRevision() });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    db.markAllNotificationsRead(req.user!);
    res.json({ success: true, revision: db.getRevision() });
  });

  // ================= MACHINE HARDWARE TELEMETRY & ADMIN SECURITY CENTER =================
  app.post('/api/machines/:id/telemetry', (req: Request, res: Response) => {
    const machineId = String(req.params.id || '').trim();
    const sourceIp = String(req.ip || req.headers['x-forwarded-for'] || 'unknown');
    const auth = db.verifyMachineTelemetryAuth(
      machineId,
      req.headers as Record<string, string | string[] | undefined>,
      req.body || {}
    );

    if (!auth.authenticated) {
      db.recordBackendSecurityEvent({
        machineId,
        threatType: 'unauthorized_device_connection',
        severity: 'critical',
        source: 'network_monitor',
        description: `Rejected unauthorized telemetry/device connection attempt for Machine #${machineId}: ${auth.reason}`,
        evidenceLog: `endpoint=/api/machines/${machineId}/telemetry | sourceIp=${sourceIp} | reason=${auth.reason}`,
      });
      trackSuspiciousTraffic(`device:${machineId}:${sourceIp}`, req.originalUrl);
      return res.status(401).json({
        success: false,
        code: 'UNAUTHORIZED_DEVICE',
        error: `Machine authentication failed: ${auth.reason}`,
      });
    }

    const result = db.ingestMachineTelemetry({
      machineId,
      payload: req.body || {},
      sourceIp,
    });

    if (!result.success) {
      return res.status(result.statusCode).json({
        success: false,
        code: result.code,
        error: result.error,
      });
    }

    res.json({
      success: true,
      machine: result.machine,
      triggeredAlerts: result.triggeredAlerts || [],
      revision: db.getRevision(),
    });
  });

  app.get('/api/security/overview', requireAuth, requireRole('admin'), (_req: AuthenticatedRequest, res: Response) => {
    res.json({
      success: true,
      ...db.getSecurityOverviewForAdmin(),
    });
  });

  app.patch('/api/security/config', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res: Response) => {
    const result = db.updateSecurityConfig(req.body || {}, req.user!);
    res.json({
      ...result,
      revision: db.getRevision(),
    });
  });

  app.get(
    '/api/security/machines/:id/provisioning',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const info = db.getMachineProvisioningInfo(req.params.id);
      if (!info) {
        return res.status(404).json({ success: false, error: 'Machine not found.' });
      }
      res.json({ success: true, provisioning: info });
    }
  );

  app.post(
    '/api/security/machines/:id/clear-inspection',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const result = db.clearMachineInspection(
        req.params.id,
        req.user!,
        typeof req.body?.notes === 'string' ? req.body.notes : undefined
      );
      if (!result.success) {
        const status = result.error?.includes('not found') ? 404 : 400;
        return res.status(status).json(result);
      }
      res.json({ ...result, revision: db.getRevision() });
    }
  );

  app.post(
    '/api/security/alerts/:id/acknowledge',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const result = db.acknowledgeSecurityAlert(
        req.params.id,
        req.user!,
        typeof req.body?.note === 'string' ? req.body.note : undefined
      );
      if (!result.success) {
        return res.status(result.error?.includes('not found') ? 404 : 400).json(result);
      }
      res.json({ ...result, revision: db.getRevision() });
    }
  );

  app.post(
    '/api/security/alerts/:id/assign',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const assigneeId = String(req.body?.assigneeId || req.body?.workerId || req.user!.id);
      const assigneeName = String(req.body?.assigneeName || req.user!.name);
      const result = db.assignSecurityAlert(
        req.params.id,
        { id: assigneeId, name: assigneeName },
        req.user!
      );
      if (!result.success) {
        return res.status(result.error?.includes('not found') ? 404 : 400).json(result);
      }
      res.json({ ...result, revision: db.getRevision() });
    }
  );

  app.post(
    '/api/security/alerts/:id/notes',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const result = db.addSecurityInvestigationNote(
        req.params.id,
        String(req.body?.note || ''),
        req.user!
      );
      if (!result.success) {
        return res.status(result.error?.includes('not found') ? 404 : 400).json(result);
      }
      res.json({ ...result, revision: db.getRevision() });
    }
  );

  app.post(
    '/api/security/alerts/:id/resolve',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const result = db.resolveSecurityAlert(
        req.params.id,
        req.user!,
        typeof req.body?.resolutionNote === 'string' ? req.body.resolutionNote : undefined,
        Boolean(req.body?.clearInspectionFlag)
      );
      if (!result.success) {
        return res.status(result.error?.includes('not found') ? 404 : 400).json(result);
      }
      res.json({ ...result, revision: db.getRevision() });
    }
  );

  app.post(
    '/api/security/simulate',
    requireAuth,
    requireRole('admin'),
    (req: AuthenticatedRequest, res: Response) => {
      const result = db.simulateSecurityEvent({
        machineId: String(req.body?.machineId || ''),
        threatType: req.body?.threatType,
        adminUser: req.user!,
        customNotes: typeof req.body?.customNotes === 'string' ? req.body.customNotes : undefined,
      });
      if (!result.success) {
        return res.status(400).json(result);
      }
      res.status(201).json({ ...result, revision: db.getRevision() });
    }
  );

  // ================= ADMIN DEMO RESET =================
  app.post('/api/system/reset', requireAuth, requireRole('admin'), (_req: AuthenticatedRequest, res: Response) => {
    db.resetToDemoDefaults();
    res.json({
      success: true,
      revision: db.getRevision(),
      message: 'Centralized database reset to clean pilot demo defaults.',
    });
  });

  return app;
}

const app = createApp();
export default app;
