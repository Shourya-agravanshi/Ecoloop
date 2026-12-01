import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from './app';
import { BackendDatabase } from './db';
import { FirestoreRepository, type FirestoreLike } from './firestoreRepository';
import {
  buildPointsTransactionsFromBags,
  computeLeaderboardForPeriod,
  DEFAULT_SCORING_CONFIG,
} from '../src/utils/leaderboardScoring';
import {
  extractOptimizedFrameFromVideo,
  mapMediaError,
} from '../src/components/common/LiveCameraCapture';
import type { RecyclingBagRecord, ResidentProfile } from '../src/types';

async function startTestServer(
  dbPath: string,
  visionAnalyzer?: Parameters<typeof createApp>[1] extends infer T ? T extends { visionAnalyzer?: infer V } ? V : never : never,
  firestoreRepo?: FirestoreRepository
): Promise<{
  baseUrl: string;
  db: BackendDatabase;
  close: () => Promise<void>;
}> {
  const db = new BackendDatabase(dbPath, firestoreRepo);
  const app = createApp(db, visionAnalyzer ? { visionAnalyzer } : undefined);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    db,
    close: async () => {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      db.close();
    },
  };
}

async function apiJson(
  baseUrl: string,
  endpoint: string,
  options: { method?: string; token?: string; body?: any; headers?: Record<string, string> } = {}
): Promise<{ status: number; headers: Headers; body: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    ...(options.headers || {}),
  };
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, headers: res.headers, body };
}

async function resetWalletTo(
  baseUrl: string,
  adminToken: string,
  residentId: string,
  targetAmount: number,
  reason: string
): Promise<void> {
  const cur = await apiJson(baseUrl, `/api/residents/${residentId}`, { token: adminToken });
  assert.equal(cur.status, 200);
  const currentBal = Number(cur.body.resident.walletBalance);
  const delta = Number((targetAmount - currentBal).toFixed(2));
  if (Math.abs(delta) >= 0.01) {
    const adj = await apiJson(baseUrl, '/api/admin/wallet/adjust', {
      method: 'POST',
      token: adminToken,
      body: { residentId, amountDelta: delta, reason },
    });
    assert.equal(adj.status, 200, `Failed to adjust wallet: ${JSON.stringify(adj.body)}`);
  }
}

function listenSse(
  baseUrl: string,
  token: string
): { events: any[]; close: () => void; waitForEvent: (type: string, timeoutMs?: number) => Promise<any> } {
  const controller = new AbortController();
  const events: any[] = [];
  const waiters: Array<{ type: string; resolve: (val: any) => void }> = [];

  (async () => {
    try {
      const res = await fetch(`${baseUrl}/api/events/stream?token=${encodeURIComponent(token)}`, {
        signal: controller.signal,
      });
      if (!res.body) return;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';
        for (const chunk of chunks) {
          const dataLine = chunk
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (dataLine) {
            try {
              const parsed = JSON.parse(dataLine.slice(6));
              events.push(parsed);
              for (let i = waiters.length - 1; i >= 0; i--) {
                if (waiters[i].type === parsed.eventType) {
                  waiters[i].resolve(parsed);
                  waiters.splice(i, 1);
                }
              }
            } catch {
              // ignore heartbeat or malformed
            }
          }
        }
      }
    } catch {
      // expected on abort
    }
  })();

  return {
    events,
    close: () => controller.abort(),
    waitForEvent: (type: string, timeoutMs = 4000) => {
      const existing = events.find((e) => e.eventType === type);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          reject(new Error(`Timed out waiting for SSE event '${type}'`));
        }, timeoutMs);
        waiters.push({
          type,
          resolve: (val) => {
            clearTimeout(timer);
            resolve(val);
          },
        });
      });
    },
  };
}

async function runAllTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecoloop-test-'));
  const dbPath = path.join(tmpDir, 'test-ecoloop.db');
  let srv = await startTestServer(dbPath);

  console.log(`\nRunning EcoLoop Synchronization & Financial Reliability Suite (DB: ${dbPath})\n`);

  try {
    // Login Admin, Worker, Resident Device A, Resident Device B
    const adminLogin = await apiJson(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: 'password', deviceInfo: 'Admin Console' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.body.token;

    const workerLogin = await apiJson(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'worker', password: 'password', deviceInfo: 'Worker Phone' },
    });
    assert.equal(workerLogin.status, 200);
    const workerToken = workerLogin.body.token;

    const devALogin = await apiJson(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'user', password: 'password', deviceInfo: 'Resident Laptop' },
    });
    assert.equal(devALogin.status, 200);
    const devAToken = devALogin.body.token;

    const devBLogin = await apiJson(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'user', password: 'password', deviceInfo: 'Resident Mobile Phone' },
    });
    assert.equal(devBLogin.status, 200);
    const devBToken = devBLogin.body.token;
    assert.notEqual(devAToken, devBToken, 'Each device should receive a distinct session token');

    // Verify Device A stays logged in after Device B logs in (Multi-device sessions)
    const devAMe = await apiJson(srv.baseUrl, '/api/auth/me', { token: devAToken });
    assert.equal(devAMe.status, 200);
    assert.ok(devAMe.body.activeDeviceCount >= 2, 'Both Device A and Device B sessions must remain active');

    // Subscribe Device B to real-time SSE stream
    const sseB = listenSse(srv.baseUrl, devBToken);
    await sseB.waitForEvent('connected');

    // ---------------- TEST 1: Basic Multi-Device Synchronization ----------------
    const updRes = await apiJson(srv.baseUrl, '/api/residents/RES-1042', {
      method: 'PATCH',
      token: devAToken,
      body: { name: 'Priya Sharma Sync', address: 'Flat 402-B, Green Glen Apartments' },
    });
    assert.equal(updRes.status, 200);
    await sseB.waitForEvent('profile_updated');

    const devBBoot = await apiJson(srv.baseUrl, '/api/bootstrap', { token: devBToken });
    assert.equal(devBBoot.status, 200);
    assert.equal(devBBoot.headers.get('cache-control'), 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const priyaOnB = devBBoot.body.data.residents.find((r: any) => r.id === 'RES-1042');
    assert.equal(priyaOnB.name, 'Priya Sharma Sync');
    assert.equal(priyaOnB.address, 'Flat 402-B, Green Glen Apartments');
    console.log('✅ Test 1 Passed: Multi-device profile sync & SSE event delivery');

    // ---------------- TEST 2: Withdrawal Synchronization ----------------
    await resetWalletTo(srv.baseUrl, adminToken, 'RES-1042', 1000, 'Test 2 baseline setup');
    const w2Res = await apiJson(srv.baseUrl, '/api/payouts/withdraw', {
      method: 'POST',
      token: devAToken,
      headers: { 'Idempotency-Key': 'test2-wdr-300' },
      body: { residentId: 'RES-1042', amount: 300, upiId: 'priya@okicici' },
    });
    assert.equal(w2Res.status, 201);
    assert.equal(w2Res.body.newBalance, 700);
    assert.equal(w2Res.body.payout.status, 'pending');

    await sseB.waitForEvent('withdrawal_requested');
    await sseB.waitForEvent('wallet_balance_updated');

    const bootB2 = await apiJson(srv.baseUrl, '/api/bootstrap', { token: devBToken });
    const priyaB2 = bootB2.body.data.residents.find((r: any) => r.id === 'RES-1042');
    assert.equal(priyaB2.walletBalance, 700);
    assert.equal(priyaB2.reservedBalance, 300);
    assert.ok(bootB2.body.data.payouts.some((p: any) => p.id === w2Res.body.payout.id && p.amount === 300));
    console.log('✅ Test 2 Passed: Withdrawal (₹1,000 -> ₹700) synchronized across Device A and Device B');

    // ---------------- TEST 3: Simultaneous Withdrawal Race Condition ----------------
    // Complete test 2 payout first cleanly, then set wallet to ₹1,000
    await apiJson(srv.baseUrl, `/api/payouts/${w2Res.body.payout.id}/complete`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Settled for next test' },
    });
    await resetWalletTo(srv.baseUrl, adminToken, 'RES-1042', 1000, 'Test 3 concurrency setup');

    const [simA, simB] = await Promise.all([
      apiJson(srv.baseUrl, '/api/payouts/withdraw', {
        method: 'POST',
        token: devAToken,
        headers: { 'Idempotency-Key': 'test3-sim-A' },
        body: { residentId: 'RES-1042', amount: 800, upiId: 'priya@okicici' },
      }),
      apiJson(srv.baseUrl, '/api/payouts/withdraw', {
        method: 'POST',
        token: devBToken,
        headers: { 'Idempotency-Key': 'test3-sim-B' },
        body: { residentId: 'RES-1042', amount: 800, upiId: 'priya@okicici' },
      }),
    ]);

    const statuses = [simA.status, simB.status].sort();
    assert.deepEqual(statuses, [201, 409], `Expected one 201 and one 409 conflict, got ${statuses}`);
    const afterSim = await apiJson(srv.baseUrl, '/api/residents/RES-1042', { token: devAToken });
    assert.equal(afterSim.body.resident.walletBalance, 200);
    assert.equal(afterSim.body.resident.reservedBalance, 800);
    console.log('✅ Test 3 Passed: Simultaneous ₹800 + ₹800 withdrawals on ₹1,000 prevented double-spend (bal=₹200)');

    // Complete that ₹800 withdrawal cleanly
    const simWinner = simA.status === 201 ? simA.body.payout : simB.body.payout;
    await apiJson(srv.baseUrl, `/api/payouts/${simWinner.id}/complete`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Settled' },
    });

    // ---------------- TEST 4: Duplicate Requests (Idempotency) ----------------
    await resetWalletTo(srv.baseUrl, adminToken, 'RES-1042', 1000, 'Test 4 idempotency setup');
    const dupKey = 'test4-dup-key-150';
    const [dup1, dup2, dup3] = await Promise.all([
      apiJson(srv.baseUrl, '/api/payouts/withdraw', {
        method: 'POST',
        token: devAToken,
        headers: { 'Idempotency-Key': dupKey },
        body: { residentId: 'RES-1042', amount: 150, upiId: 'priya@okicici' },
      }),
      apiJson(srv.baseUrl, '/api/payouts/withdraw', {
        method: 'POST',
        token: devAToken,
        headers: { 'Idempotency-Key': dupKey },
        body: { residentId: 'RES-1042', amount: 150, upiId: 'priya@okicici' },
      }),
      apiJson(srv.baseUrl, '/api/payouts/withdraw', {
        method: 'POST',
        token: devAToken,
        headers: { 'Idempotency-Key': dupKey },
        body: { residentId: 'RES-1042', amount: 150, upiId: 'priya@okicici' },
      }),
    ]);

    assert.equal(dup1.body.payout.id, dup2.body.payout.id);
    assert.equal(dup2.body.payout.id, dup3.body.payout.id);
    const afterDup = await apiJson(srv.baseUrl, '/api/residents/RES-1042', { token: devAToken });
    assert.equal(afterDup.body.resident.walletBalance, 850);
    assert.equal(afterDup.body.resident.reservedBalance, 150);
    console.log('✅ Test 4 Passed: Duplicate requests with same Idempotency-Key created only 1 withdrawal');

    // ---------------- TEST 5: Page Refresh & Full Server Restart Persistence ----------------
    await apiJson(srv.baseUrl, `/api/payouts/${dup1.body.payout.id}/complete`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Completed before server restart' },
    });

    sseB.close();
    await srv.close();

    // Restart backend server from the SAME SQLite file
    srv = await startTestServer(dbPath);
    const devAMeAfterRestart = await apiJson(srv.baseUrl, '/api/auth/me', { token: devAToken });
    const devBMeAfterRestart = await apiJson(srv.baseUrl, '/api/auth/me', { token: devBToken });
    assert.equal(devAMeAfterRestart.status, 200, 'Device A token survives server restart');
    assert.equal(devBMeAfterRestart.status, 200, 'Device B token survives server restart');

    const bootAfterRestart = await apiJson(srv.baseUrl, '/api/bootstrap', { token: devBToken });
    const priyaRestart = bootAfterRestart.body.data.residents.find((r: any) => r.id === 'RES-1042');
    assert.equal(priyaRestart.walletBalance, 850);
    assert.equal(priyaRestart.reservedBalance, 0);
    const persistedPayout = bootAfterRestart.body.data.payouts.find((p: any) => p.id === dup1.body.payout.id);
    assert.equal(persistedPayout.status, 'completed');
    console.log('✅ Test 5 Passed: Sessions, wallet balance (₹850), and payout status persist across server restarts');

    // ---------------- TEST 6: Network Failure Safe Retry ----------------
    // Simulate client calling withdraw (committed on server, response lost), then retrying with same idempotency key
    const netKey = 'test6-net-drop-100';
    const committedButDropped = await apiJson(srv.baseUrl, '/api/payouts/withdraw', {
      method: 'POST',
      token: devAToken,
      headers: { 'Idempotency-Key': netKey },
      body: { residentId: 'RES-1042', amount: 100, upiId: 'priya@okicici' },
    });
    assert.equal(committedButDropped.status, 201);

    // Client retries after reconnect with the SAME idempotency key
    const safeRetry = await apiJson(srv.baseUrl, '/api/payouts/withdraw', {
      method: 'POST',
      token: devAToken,
      headers: { 'Idempotency-Key': netKey },
      body: { residentId: 'RES-1042', amount: 100, upiId: 'priya@okicici' },
    });
    assert.equal(safeRetry.status, 200);
    assert.equal(safeRetry.body.deduplicated, true);
    assert.equal(safeRetry.body.payout.id, committedButDropped.body.payout.id);
    assert.equal(safeRetry.body.newBalance, 750);
    console.log('✅ Test 6 Passed: Network retry with preserved idempotency key returns original payout without double deduction');

    // ---------------- TEST 7: Admin Approval & Rejection Refund ----------------
    const sseB2 = listenSse(srv.baseUrl, devBToken);
    await sseB2.waitForEvent('connected');

    // Reject requires mandatory reason
    const badReject = await apiJson(
      srv.baseUrl,
      `/api/payouts/${committedButDropped.body.payout.id}/reject`,
      { method: 'POST', token: adminToken, body: {} }
    );
    assert.equal(badReject.status, 400);

    // Admin rejects the ₹100 withdrawal -> refunds back to ₹850!
    const goodReject = await apiJson(
      srv.baseUrl,
      `/api/payouts/${committedButDropped.body.payout.id}/reject`,
      { method: 'POST', token: adminToken, body: { reason: 'Test compliance rejection refund' } }
    );
    assert.equal(goodReject.status, 200);
    assert.equal(goodReject.body.payout.status, 'rejected');
    assert.equal(goodReject.body.newBalance, 850);
    assert.equal(goodReject.body.reservedBalance, 0);
    await sseB2.waitForEvent('withdrawal_rejected');

    // Trying to approve/complete an already rejected payout must return 409 Conflict!
    const illegalDoubleTransition = await apiJson(
      srv.baseUrl,
      `/api/payouts/${committedButDropped.body.payout.id}/complete`,
      { method: 'POST', token: adminToken, body: {} }
    );
    assert.equal(illegalDoubleTransition.status, 409);

    // Approve -> Complete path
    const reqForApprove = await apiJson(srv.baseUrl, '/api/payouts/withdraw', {
      method: 'POST',
      token: devAToken,
      headers: { 'Idempotency-Key': 'test7-approve-flow' },
      body: { residentId: 'RES-1042', amount: 50, upiId: 'priya@okicici' },
    });
    const approveRes = await apiJson(
      srv.baseUrl,
      `/api/payouts/${reqForApprove.body.payout.id}/approve`,
      { method: 'POST', token: adminToken, body: { reason: 'Approved' } }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.payout.status, 'approved');
    await sseB2.waitForEvent('withdrawal_approved');
    sseB2.close();
    console.log('✅ Test 7 Passed: Admin approval, rejection with atomic refund, and live resident sync verified');

    // ---------------- TEST 8: Role Security ----------------
    const unauth = await apiJson(srv.baseUrl, '/api/bootstrap');
    assert.equal(unauth.status, 401);

    const otherProfile = await apiJson(srv.baseUrl, '/api/residents/RES-1043', { token: devAToken });
    assert.equal(otherProfile.status, 403);

    const otherPayouts = await apiJson(srv.baseUrl, '/api/payouts?residentId=RES-1043', { token: devAToken });
    assert.equal(otherPayouts.status, 403);

    const otherTx = await apiJson(srv.baseUrl, '/api/transactions?residentId=RES-1043', { token: devAToken });
    assert.equal(otherTx.status, 403);

    const stealWithdraw = await apiJson(srv.baseUrl, '/api/payouts/withdraw', {
      method: 'POST',
      token: devAToken,
      body: { residentId: 'RES-1043', amount: 50, upiId: 'hack@okicici' },
    });
    assert.equal(stealWithdraw.status, 403);

    // Resident cannot escalate privilege or overwrite walletBalance via profile PATCH
    const tamperRes = await apiJson(srv.baseUrl, '/api/residents/RES-1042', {
      method: 'PATCH',
      token: devAToken,
      body: { walletBalance: 999999 },
    });
    assert.equal(tamperRes.status, 200);
    assert.notEqual(tamperRes.body.resident.walletBalance, 999999);

    // Resident / Worker cannot run Admin operations
    const resAdminApprove = await apiJson(
      srv.baseUrl,
      `/api/payouts/${reqForApprove.body.payout.id}/complete`,
      { method: 'POST', token: devAToken, body: {} }
    );
    assert.equal(resAdminApprove.status, 403);

    const workerAdminAdj = await apiJson(srv.baseUrl, '/api/admin/wallet/adjust', {
      method: 'POST',
      token: workerToken,
      body: { residentId: 'RES-1042', amountDelta: 100, reason: 'Unauthorized' },
    });
    assert.equal(workerAdminAdj.status, 403);

    const workerViewPayouts = await apiJson(srv.baseUrl, '/api/payouts', { token: workerToken });
    assert.equal(workerViewPayouts.status, 403);

    // Peer leaderboard data must scrub private PII and wallet info
    const bootPriv = await apiJson(srv.baseUrl, '/api/bootstrap', { token: devAToken });
    const peer1043 = bootPriv.body.data.residents.find((r: any) => r.id === 'RES-1043');
    assert.equal(peer1043.walletBalance, 0);
    assert.equal(peer1043.phone, '');
    assert.equal(peer1043.email, '');
    console.log('✅ Test 8 Passed: Strict role security & cross-account isolation verified');

    // ---------------- TEST 9: Existing Functionality + Immutability + Logout ----------------
    // 1. Complaint filed by Resident -> Admin assigns to Worker -> Worker resolves
    const cmpCreate = await apiJson(srv.baseUrl, '/api/complaints', {
      method: 'POST',
      token: devAToken,
      body: {
        residentId: 'RES-1042',
        category: 'Kiosk Machine Offline / Full',
        title: 'Sync test complaint',
        description: 'Testing end-to-end complaint lifecycle across roles',
        priority: 'high',
      },
    });
    assert.equal(cmpCreate.status, 201);
    const cmpId = cmpCreate.body.complaint.id;

    const cmpAssign = await apiJson(srv.baseUrl, `/api/complaints/${cmpId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { assignedWorkerId: 'EL-W-108', assignedWorkerName: 'Ramesh Kumar', status: 'in_progress' },
    });
    assert.equal(cmpAssign.status, 200);

    const cmpResolve = await apiJson(srv.baseUrl, `/api/complaints/${cmpId}`, {
      method: 'PATCH',
      token: workerToken,
      body: { status: 'resolved', updateNote: 'Cleared and verified' },
    });
    assert.equal(cmpResolve.status, 200);
    assert.equal(cmpResolve.body.complaint.status, 'resolved');

    // 2. SQLite Immutability Trigger Verification on wallet_transactions
    const rawDb = new DatabaseSync(dbPath);
    assert.throws(() => {
      rawDb.exec(`UPDATE wallet_transactions SET amount = 0`);
    }, /immutable/);
    assert.throws(() => {
      rawDb.exec(`DELETE FROM wallet_transactions`);
    }, /immutable/);
    rawDb.close();

    // ---------------- TEST 10: Complete Recycling Performance, Purity, Streak & Reward Workflow ----------------
    const res1042Before = await apiJson(srv.baseUrl, '/api/residents/RES-1042', { token: devAToken });
    const walletBeforeBags = res1042Before.body.resident.walletBalance;

    // 1. Worker sees bags without private wallet/reward fields
    const workerBags = await apiJson(srv.baseUrl, '/api/bags', { token: workerToken });
    assert.equal(workerBags.status, 200);
    assert.ok(workerBags.body.bags.length >= 4);
    assert.equal(workerBags.body.bags[0].rewardBreakdown, undefined);
    assert.equal(workerBags.body.bags[0].rewardCreditedAmount, undefined);

    // 2. Resident cannot submit bag for another resident, and pending bag does not alter wallet
    const crossSubmit = await apiJson(srv.baseUrl, '/api/bags', {
      method: 'POST',
      token: devAToken,
      body: { residentId: 'RES-1043', bagColor: 'blue', wasteCategory: 'plastic', submittedWeightKg: 2 },
    });
    assert.equal(crossSubmit.status, 403);

    const sseB3 = listenSse(srv.baseUrl, devBToken);
    await sseB3.waitForEvent('connected');

    const bagCreate = await apiJson(srv.baseUrl, '/api/bags', {
      method: 'POST',
      token: devAToken,
      headers: { 'Idempotency-Key': 'test10-bag-1' },
      body: {
        residentId: 'RES-1042',
        bagColor: 'blue',
        wasteCategory: 'plastic',
        submittedWeightKg: 5.0,
        kioskName: 'Indiranagar Test Kiosk',
      },
    });
    assert.equal(bagCreate.status, 201);
    const createdBagId = bagCreate.body.bag.id;

    // Idempotent duplicate submission returns existing record cleanly
    const bagDup = await apiJson(srv.baseUrl, '/api/bags', {
      method: 'POST',
      token: devAToken,
      headers: { 'Idempotency-Key': 'test10-bag-1' },
      body: {
        residentId: 'RES-1042',
        bagColor: 'blue',
        wasteCategory: 'plastic',
        submittedWeightKg: 5.0,
      },
    });
    assert.equal(bagDup.status, 200);
    assert.equal(bagDup.body.deduplicated, true);
    assert.equal(bagDup.body.bag.id, createdBagId);

    // Wallet untouched while bag is pending
    const resAfterSubmit = await apiJson(srv.baseUrl, '/api/residents/RES-1042', { token: devBToken });
    assert.equal(resAfterSubmit.body.resident.walletBalance, walletBeforeBags);

    // 3. Worker verifies Blue bag; tampered purityPct/rewardAmount fields must be ignored by server
    // Payout uses strictly ₹12/kg (Blue) × acceptedWeightKg × qualityFactor (95% -> 1.0×)
    const verifyRes = await apiJson(srv.baseUrl, `/api/bags/${createdBagId}/verify`, {
      method: 'POST',
      token: workerToken,
      body: {
        measuredWeightKg: 5.0,
        acceptedWeightKg: 4.75,
        rejectedWeightKg: 0.25,
        wasteCategory: 'plastic',
        notes: 'Scale check verified clean PET bottles',
        purityPct: 12,
        rewardAmount: 9999,
      },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.bag.purityPct, 95);
    assert.equal(verifyRes.body.bag.purityCategory, 'Excellent');
    // Unified formula: 5.0 kg measured × ₹12/kg (Blue) × 1.0 (Full Pay) = ₹60.00
    assert.equal(verifyRes.body.bag.rewardCreditedAmount, 60);
    assert.equal(Number((verifyRes.body.newBalance - walletBeforeBags).toFixed(2)), 60);
    await sseB3.waitForEvent('bag_verified');

    // Device B confirms synced balance
    const devBWallet = await apiJson(srv.baseUrl, '/api/residents/RES-1042', { token: devBToken });
    assert.equal(devBWallet.body.resident.walletBalance, verifyRes.body.newBalance);

    // 4. Reverification applies exact weight delta while remaining clean
    //    (4.8 kg measured, 4.5 kg accepted = 93.8% -> 1.0x = ₹57.60 -> delta -₹2.40)
    const reverifyRes = await apiJson(srv.baseUrl, `/api/bags/${createdBagId}/verify`, {
      method: 'POST',
      token: adminToken,
      body: {
        measuredWeightKg: 4.8,
        acceptedWeightKg: 4.5,
        rejectedWeightKg: 0.3,
        wasteCategory: 'plastic',
      },
    });
    assert.equal(reverifyRes.status, 200);
    assert.equal(reverifyRes.body.bag.purityPct, 93.8);
    assert.equal(reverifyRes.body.bag.rewardCreditedAmount, 57.6);
    assert.equal(Number((reverifyRes.body.newBalance - verifyRes.body.newBalance).toFixed(2)), -2.4);

    // 5. Low-purity verified bag (60% -> 0.5× Reduced Pay: 2.0kg measured × ₹12 × 0.5 = ₹12.00)
    // Also resets currentCleanStreak to 0, while saved milestone badge 5 remains!
    const lowBagCreate = await apiJson(srv.baseUrl, '/api/bags', {
      method: 'POST',
      token: devAToken,
      body: { residentId: 'RES-1042', bagColor: 'blue', wasteCategory: 'paper', submittedWeightKg: 2.0 },
    });
    assert.equal(lowBagCreate.status, 201);
    const lowVerify = await apiJson(srv.baseUrl, `/api/bags/${lowBagCreate.body.bag.id}/verify`, {
      method: 'POST',
      token: workerToken,
      body: { measuredWeightKg: 2.0, acceptedWeightKg: 1.2, rejectedWeightKg: 0.8, wasteCategory: 'paper' },
    });
    assert.equal(lowVerify.status, 200);
    assert.equal(lowVerify.body.bag.purityPct, 60);
    assert.equal(lowVerify.body.bag.purityCategory, 'Average');
    assert.equal(lowVerify.body.bag.rewardCreditedAmount, 12);

    // Also verify Green bag rate is strictly ₹3/kg (4.0 kg @ 100% -> 4.0 × ₹3 × 1.0 = ₹12.00)
    const greenBagCreate = await apiJson(srv.baseUrl, '/api/bags', {
      method: 'POST',
      token: devAToken,
      body: { residentId: 'RES-1042', bagColor: 'green', wasteCategory: 'other', submittedWeightKg: 4.0 },
    });
    assert.equal(greenBagCreate.status, 201);
    const greenVerify = await apiJson(srv.baseUrl, `/api/bags/${greenBagCreate.body.bag.id}/verify`, {
      method: 'POST',
      token: workerToken,
      body: { measuredWeightKg: 4.0, acceptedWeightKg: 4.0, rejectedWeightKg: 0, wasteCategory: 'other' },
    });
    assert.equal(greenVerify.status, 200);
    assert.equal(greenVerify.body.bag.rewardCreditedAmount, 12);

    const bootAfterGreen = await apiJson(srv.baseUrl, '/api/bootstrap', { token: devBToken });
    assert.equal(bootAfterGreen.body.data.residents.find((r: any) => r.id === 'RES-1042').cleanStreak, 1);
    assert.ok(bootAfterGreen.body.data.unlockedMilestonesByResident['RES-1042'].includes(5));

    // 6. Rejecting pending seed bag BAG-2026-906 awards ₹0 and keeps streak unaffected
    const rejectPendingRes = await apiJson(srv.baseUrl, '/api/bags/BAG-2026-906/verify', {
      method: 'POST',
      token: workerToken,
      body: { rejectBag: true, notes: 'Mixed hazardous wet & glass shards' },
    });
    assert.equal(rejectPendingRes.status, 200);
    assert.equal(rejectPendingRes.body.bag.status, 'rejected');
    assert.equal(rejectPendingRes.body.bag.rewardCreditedAmount, 0);

    // 7. Reward config role security & admin update + SSE broadcast
    const workerCfgAttempt = await apiJson(srv.baseUrl, '/api/reward-config', {
      method: 'PATCH',
      token: workerToken,
      body: { blueBagRateInrPerKg: 99 },
    });
    assert.equal(workerCfgAttempt.status, 403);

    const adminCfgUpdate = await apiJson(srv.baseUrl, '/api/reward-config', {
      method: 'PATCH',
      token: adminToken,
      body: { cleanThresholdPct: 88, greenBagRateInrPerKg: 4, blueBagRateInrPerKg: 14 },
    });
    assert.equal(adminCfgUpdate.status, 200);
    assert.equal(adminCfgUpdate.body.config.cleanThresholdPct, 88);
    assert.equal(adminCfgUpdate.body.config.greenBagRateInrPerKg, 4);
    assert.equal(adminCfgUpdate.body.config.blueBagRateInrPerKg, 14);
    await sseB3.waitForEvent('reward_config_updated');
    sseB3.close();
    console.log('✅ Test 10 Passed: Complete bag purity, streak/milestones, delta reward, config & SSE sync verified');

    // ---------------- TEST 11: Mandatory Leaderboard Scoring, Residents A/B/C, Period Isolation & Audit ----------------
    // 1. Seed consistency: Priya Sharma (RES-1042, 73.5 kg lifetime) ranks #1 across all periods,
    //    and weekly weight != lifetime weight (no period mixing!)
    for (const p of ['weekly', 'monthly', 'annual', 'all_time'] as const) {
      const lbRes = await apiJson(srv.baseUrl, `/api/leaderboard?period=${p}`, { token: devBToken });
      assert.equal(lbRes.status, 200);
      assert.equal(lbRes.body.entries[0].residentId, 'RES-1042', `Priya must rank #1 in ${p}`);
      const b0 = lbRes.body.entries[0].scoreBreakdown;
      assert.equal(
        Number((b0.weightPoints + b0.bagPoints + b0.purityBonusPoints + b0.consistencyBonusPoints + b0.adjustmentPoints).toFixed(2)),
        lbRes.body.entries[0].points
      );
    }

    // 2. Residents A, B, C deterministic scoring & ranking verification:
    //    Resident A: 10 kg accepted, 5 verified bags (reaching 10 clean streak), 95% purity
    //    Resident B: 20 kg accepted, 3 verified bags, 80% purity, 3 clean streak
    //    Resident C: 5 kg accepted, 5 verified bags (15 clean streak), 98% purity
    const unitNow = '2026-11-30T10:00:00.000Z';
    const mkRes = (id: string, name: string): ResidentProfile => ({
      id,
      name,
      username: id.toLowerCase(),
      phone: '',
      email: '',
      address: '',
      ward: 'Ward 14',
      apartment: 'A-1',
      society: 'Test Society',
      totalDeposits: 0,
      cleanStreak: 0,
      walletBalance: 0,
      reservedBalance: 0,
      lifetimeEarnings: 0,
      status: 'active',
      registeredDate: '2026-11-01',
      pointsWeekly: 0,
      pointsMonthly: 0,
      pointsAnnual: 0,
      pointsAllTime: 0,
      totalKgRecycled: 0,
      badges: [],
    });
    const mkVerifiedBag = (
      id: string,
      residentId: string,
      acceptedWeightKg: number,
      purityPct: number,
      verifiedAt = unitNow
    ): RecyclingBagRecord => ({
      id,
      residentId,
      residentName: residentId,
      ward: 'Ward 14',
      kioskName: 'Test',
      bagColor: 'blue',
      wasteCategory: 'plastic',
      submittedWeightKg: Number((acceptedWeightKg / (purityPct / 100)).toFixed(2)),
      measuredWeightKg: Number((acceptedWeightKg / (purityPct / 100)).toFixed(2)),
      acceptedWeightKg,
      rejectedWeightKg: 0,
      purityPct,
      status: 'verified',
      submittedAt: verifiedAt,
      verifiedAt,
    });

    const abcResidents = [
      mkRes('RES-A', 'Resident A'),
      mkRes('RES-B', 'Resident B'),
      mkRes('RES-C', 'Resident C'),
    ];
    // For Resident A: 5 earlier clean bags (last month, non-weekly 0 kg or prior streak 5) + 5 current-week bags totaling 10 kg @ 95% (reaches streak 10 -> +50 bonus!)
    // Actually let's place Resident A's 5 prior clean bags in Oct so Weekly & All-Time test both!
    const abcBags: RecyclingBagRecord[] = [
      // Resident A prior 5 clean bags in Oct (builds clean streak 5, 0 kg in weekly check; or wait: let's check pure 10kg/5bags/10streak cleanly)
      ...Array.from({ length: 5 }, (_, i) =>
        mkVerifiedBag(`A-OCT-${i}`, 'RES-A', 2, 95, `2026-10-0${i + 1}T10:00:00.000Z`)
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        mkVerifiedBag(`A-WK-${i}`, 'RES-A', 2, 95, `2026-11-30T0${i + 1}:00:00.000Z`)
      ),
      // Resident B: 3 verified bags totaling 20 kg @ 80% purity (streak 0 since <90% clean threshold, or 3 bags 80%)
      mkVerifiedBag('B-1', 'RES-B', 7, 80, '2026-11-30T02:00:00.000Z'),
      mkVerifiedBag('B-2', 'RES-B', 7, 80, '2026-11-30T03:00:00.000Z'),
      mkVerifiedBag('B-3', 'RES-B', 6, 80, '2026-11-30T04:00:00.000Z'),
      // Resident C: 10 earlier clean bags in Oct + 5 bags of 1 kg (5 kg total) @ 98% in Nov week (streak 15)
      ...Array.from({ length: 10 }, (_, i) =>
        mkVerifiedBag(`C-OCT-${i}`, 'RES-C', 1, 98, `2026-10-${String(i + 1).padStart(2, '0')}T10:00:00.000Z`)
      ),
      ...Array.from({ length: 5 }, (_, i) =>
        mkVerifiedBag(`C-WK-${i}`, 'RES-C', 1, 98, `2026-11-30T0${i + 1}:00:00.000Z`)
      ),
      // Pending & Rejected bags must NEVER contribute points!
      {
        id: 'C-PENDING',
        residentId: 'RES-C',
        residentName: 'RES-C',
        ward: 'Ward 14',
        kioskName: 'Test',
        bagColor: 'blue',
        wasteCategory: 'plastic',
        submittedWeightKg: 100,
        status: 'pending',
        submittedAt: '2026-11-30T08:00:00.000Z',
      },
      {
        id: 'C-REJECTED',
        residentId: 'RES-C',
        residentName: 'RES-C',
        ward: 'Ward 14',
        kioskName: 'Test',
        bagColor: 'blue',
        wasteCategory: 'plastic',
        submittedWeightKg: 100,
        measuredWeightKg: 100,
        acceptedWeightKg: 0,
        rejectedWeightKg: 100,
        purityPct: 0,
        status: 'rejected',
        submittedAt: '2026-11-30T08:10:00.000Z',
        verifiedAt: '2026-11-30T08:20:00.000Z',
      },
    ];
    const abcTx = buildPointsTransactionsFromBags({
      bags: abcBags,
      config: DEFAULT_SCORING_CONFIG,
    });
    const abcWeekly = computeLeaderboardForPeriod({
      residents: abcResidents,
      bags: abcBags,
      pointsTransactions: abcTx,
      period: 'weekly',
      config: DEFAULT_SCORING_CONFIG,
      referenceDate: new Date('2026-11-30T12:00:00.000Z'),
    });
    // Weekly verification of Residents A (10kg, 5 bags, 95%, hits 10 streak -> +50):
    //   Weight=100, Bag=25, Purity=20, Streak10=50 => 195 pts!
    // Resident B (20kg, 3 bags, 80%, 0 streak):
    //   Weight=200, Bag=15, Purity=20 (10%), Streak=0 => 235 pts!
    // Resident C (5kg, 5 bags, 98%, streak=15):
    //   Weight=50, Bag=25, Purity=10 (20%), Streak=0 (10 was hit in Oct) => 85 pts!
    const wB = abcWeekly.find((e) => e.residentId === 'RES-B')!;
    const wA = abcWeekly.find((e) => e.residentId === 'RES-A')!;
    const wC = abcWeekly.find((e) => e.residentId === 'RES-C')!;
    assert.equal(wB.points, 235);
    assert.equal(wB.totalKg, 20);
    assert.equal(wB.verifiedBags, 3);
    assert.equal(wB.averagePurityPct, 80);
    assert.equal(wA.points, 195);
    assert.equal(wA.scoreBreakdown.weightPoints, 100);
    assert.equal(wA.scoreBreakdown.bagPoints, 25);
    assert.equal(wA.scoreBreakdown.purityBonusPoints, 20);
    assert.equal(wA.scoreBreakdown.consistencyBonusPoints, 50);
    assert.equal(wC.points, 85);
    assert.equal(wB.rank, 1);
    assert.equal(wA.rank, 2);
    assert.equal(wC.rank, 3);

    // Deterministic tie-breaker test (same points -> higher kg wins!)
    const tieRes = [mkRes('TIE-LOWKG', 'Low Kg'), mkRes('TIE-HIGHKG', 'High Kg')];
    const tieBags: RecyclingBagRecord[] = [
      mkVerifiedBag('T-1', 'TIE-LOWKG', 5, 95, unitNow),
      mkVerifiedBag('T-2', 'TIE-HIGHKG', 6, 70, unitNow), // same points: adjust via tx
    ];
    const tieTx = [
      {
        ...buildPointsTransactionsFromBags({ bags: [tieBags[0]], config: DEFAULT_SCORING_CONFIG })[0],
        totalPoints: 100,
        weightPoints: 100,
        bagPoints: 0,
        purityBonusPoints: 0,
      },
      {
        ...buildPointsTransactionsFromBags({ bags: [tieBags[1]], config: DEFAULT_SCORING_CONFIG })[0],
        totalPoints: 100,
        weightPoints: 100,
        bagPoints: 0,
        purityBonusPoints: 0,
      },
    ];
    const tieLb = computeLeaderboardForPeriod({
      residents: tieRes,
      bags: tieBags,
      pointsTransactions: tieTx,
      period: 'weekly',
      config: DEFAULT_SCORING_CONFIG,
      referenceDate: new Date('2026-11-30T12:00:00.000Z'),
    });
    assert.equal(tieLb[0].residentId, 'TIE-HIGHKG');
    assert.equal(tieLb[0].rank, 1);
    assert.equal(tieLb[1].rank, 2);

    // 3. Live API end-to-end: Admin Scoring Config v2 preserves historical transactions,
    //    Admin Adjustment & Recalculation Audit work and broadcast SSE!
    const sseB4 = listenSse(srv.baseUrl, devBToken);
    await sseB4.waitForEvent('connected');

    const scoringCfgRes = await apiJson(srv.baseUrl, '/api/scoring-config', {
      method: 'PATCH',
      token: adminToken,
      body: { pointsPerKg: 15, pointsPerVerifiedBag: 8 },
    });
    assert.equal(scoringCfgRes.status, 200);
    assert.equal(scoringCfgRes.body.scoringConfig.version, 2);
    await sseB4.waitForEvent('scoring_config_updated');

    // Historical points transactions stay at v1!
    const adminBootV2 = await apiJson(srv.baseUrl, '/api/bootstrap', { token: adminToken });
    const oldSeedTx = adminBootV2.body.data.pointsTransactions.find((t: any) => t.bagId === 'BAG-2026-909');
    assert.equal(oldSeedTx.scoringConfigVersion, 1);

    // Worker cannot alter scoring config
    const workerScoringErr = await apiJson(srv.baseUrl, '/api/scoring-config', {
      method: 'PATCH',
      token: workerToken,
      body: { pointsPerKg: 999 },
    });
    assert.equal(workerScoringErr.status, 403);

    // Audited adjustment & recalculation
    const ptsAdjRes = await apiJson(srv.baseUrl, '/api/points/adjust', {
      method: 'POST',
      token: adminToken,
      headers: { 'Idempotency-Key': 'test11-adj-1' },
      body: { residentId: 'RES-1042', pointsDelta: 25, reason: 'Community clean-up drive bonus' },
    });
    assert.equal(ptsAdjRes.status, 201);
    await sseB4.waitForEvent('points_adjusted');

    const recalcRes = await apiJson(srv.baseUrl, '/api/points/recalculate', {
      method: 'POST',
      token: adminToken,
      body: { residentId: 'RES-1042', reason: 'Apply v2 rates per committee decision' },
    });
    assert.equal(recalcRes.status, 200);
    assert.ok(recalcRes.body.adjustedCount >= 1);
    sseB4.close();
    console.log('✅ Test 11 Passed: Leaderboard scoring formula, Residents A/B/C, tie-breaking, rule versioning & SSE sync verified');

    // =====================================================================
    // TEST 12: Machine Security, Tamper Detection & Unauthorized Access Alerts
    // =====================================================================
    const sseAdminSec = listenSse(srv.baseUrl, adminToken);
    await sseAdminSec.waitForEvent('connected');

    // (1) Enclosure tamper simulation ([SIMULATED TEST])
    const simEncRes = await apiJson(srv.baseUrl, '/api/security/simulate', {
      method: 'POST',
      token: adminToken,
      body: { machineId: 'K-BLR-01', threatType: 'enclosure_tamper', customNotes: 'Security drill #1' },
    });
    assert.equal(simEncRes.status, 201);
    assert.equal(simEncRes.body.alert.isSimulated, true);
    assert.equal(simEncRes.body.alert.source, 'simulated_test');
    assert.ok(simEncRes.body.alert.title.startsWith('[SIMULATED TEST]'));
    assert.equal(simEncRes.body.alert.severity, 'critical');
    assert.equal(simEncRes.body.alert.machineId, 'K-BLR-01');
    assert.ok(simEncRes.body.alert.machineLocation);
    assert.ok(simEncRes.body.alert.detectedAt);
    assert.equal(simEncRes.body.machine.remoteControlsRestricted, true);

    // Real-time SSE notification & Admin Notification Center delivery (Scenario 6 & 7)
    const secEvt = await sseAdminSec.waitForEvent('security_alert_created');
    assert.equal(secEvt.recordId, simEncRes.body.alert.id);
    const adminNotifs = await apiJson(srv.baseUrl, '/api/notifications', { token: adminToken });
    assert.ok(adminNotifs.body.notifications.some((n: any) => n.linkId === simEncRes.body.alert.id));

    // Safe protection guard: remote kiosk PATCH is blocked (409) and logs restricted_control_attempt
    const restrictedPatch = await apiJson(srv.baseUrl, '/api/kiosks/K-BLR-01', {
      method: 'PATCH',
      token: adminToken,
      body: { bagStockChange: 5 },
    });
    assert.equal(restrictedPatch.status, 409);
    assert.equal(restrictedPatch.body.code, 'MACHINE_CONTROL_RESTRICTED');

    // (2) Abnormal vibration simulation & (3) Power disconnect simulation
    const simVibRes = await apiJson(srv.baseUrl, '/api/security/simulate', {
      method: 'POST',
      token: adminToken,
      body: { machineId: 'K-BLR-02', threatType: 'abnormal_vibration' },
    });
    assert.equal(simVibRes.status, 201);
    assert.equal(simVibRes.body.alert.severity, 'warning');
    assert.equal(simVibRes.body.alert.isSimulated, true);

    const simPwrRes = await apiJson(srv.baseUrl, '/api/security/simulate', {
      method: 'POST',
      token: adminToken,
      body: { machineId: 'K-BLR-02', threatType: 'power_disconnect' },
    });
    assert.equal(simPwrRes.status, 201);
    assert.equal(simPwrRes.body.alert.severity, 'critical');

    // (4) Real repeated failed login attempts -> creates backend_security failed_auth_burst alert
    for (let i = 0; i < 3; i++) {
      const failLogin = await apiJson(srv.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { username: 'user', password: `wrong-pass-${i}` },
      });
      assert.equal(failLogin.status, 401);
    }
    // Reset rate limit counter cleanly by logging in legitimately once
    const recoverLogin = await apiJson(srv.baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { username: 'user', password: 'password' },
    });
    assert.equal(recoverLogin.status, 200);

    // (5) Real unauthorized machine connection attempt (invalid device secret -> 401 + critical alert)
    const badTelemetry = await apiJson(srv.baseUrl, '/api/machines/K-BLR-02/telemetry', {
      method: 'POST',
      headers: { 'x-ecoloop-device-secret': 'invalid-secret-attempt' },
      body: { enclosureOpen: true },
    });
    assert.equal(badTelemetry.status, 401);
    assert.equal(badTelemetry.body.code, 'UNAUTHORIZED_DEVICE');

    // (9) Unauthorized resident/worker rejection on Security API (403) + bootstrap isolation
    const residentSecDeny = await apiJson(srv.baseUrl, '/api/security/overview', { token: devBToken });
    assert.equal(residentSecDeny.status, 403);
    const workerSecDeny = await apiJson(srv.baseUrl, '/api/security/simulate', {
      method: 'POST',
      token: workerToken,
      body: { machineId: 'K-BLR-01', threatType: 'enclosure_tamper' },
    });
    assert.equal(workerSecDeny.status, 403);
    const residentBootSec = await apiJson(srv.baseUrl, '/api/bootstrap', { token: devBToken });
    assert.deepEqual(residentBootSec.body.data.securityAlerts, []);

    // Verify real backend & network alerts exist with exact machine metadata & non-simulated flags
    const secOverview = await apiJson(srv.baseUrl, '/api/security/overview', { token: adminToken });
    assert.equal(secOverview.status, 200);
    const allAlerts: any[] = secOverview.body.alerts;
    assert.ok(allAlerts.some((a) => a.threatType === 'failed_auth_burst' && a.isSimulated === false));
    assert.ok(allAlerts.some((a) => a.threatType === 'unauthorized_device_connection' && a.machineId === 'K-BLR-02' && a.isSimulated === false));
    assert.ok(allAlerts.some((a) => a.threatType === 'unauthorized_access' && a.severity === 'critical' && a.isSimulated === false));

    // (8) Incident acknowledgement -> assignment -> investigation note -> resolution -> inspection clearance
    const ackRes = await apiJson(srv.baseUrl, `/api/security/alerts/${simEncRes.body.alert.id}/acknowledge`, {
      method: 'POST',
      token: adminToken,
      body: { note: 'Checking enclosure seal on K-BLR-01' },
    });
    assert.equal(ackRes.status, 200);
    assert.equal(ackRes.body.alert.status, 'acknowledged');

    const assignSecRes = await apiJson(srv.baseUrl, `/api/security/alerts/${simEncRes.body.alert.id}/assign`, {
      method: 'POST',
      token: adminToken,
      body: { assigneeId: 'WRK-101', assigneeName: 'Ramesh Kumar' },
    });
    assert.equal(assignSecRes.status, 200);
    assert.equal(assignSecRes.body.alert.status, 'investigating');

    const noteSecRes = await apiJson(srv.baseUrl, `/api/security/alerts/${simEncRes.body.alert.id}/notes`, {
      method: 'POST',
      token: adminToken,
      body: { note: 'Physical door latch confirmed intact during site check.' },
    });
    assert.equal(noteSecRes.status, 200);
    assert.ok(noteSecRes.body.alert.investigationNotes.length >= 3);

    const resolveSecRes = await apiJson(srv.baseUrl, `/api/security/alerts/${simEncRes.body.alert.id}/resolve`, {
      method: 'POST',
      token: adminToken,
      body: { resolutionNote: 'Completed drill & verified hardware latch', clearInspectionFlag: true },
    });
    assert.equal(resolveSecRes.status, 200);
    assert.equal(resolveSecRes.body.alert.status, 'resolved');

    // Note: restrictedPatch also generated an active critical alert on K-BLR-01; resolve open critical alerts before clearing lock
    const openCritK1 = secOverview.body.alerts
      .filter((a: any) => a.machineId === 'K-BLR-01' && a.id !== simEncRes.body.alert.id && a.severity === 'critical');
    for (const a of openCritK1) {
      await apiJson(srv.baseUrl, `/api/security/alerts/${a.id}/resolve`, {
        method: 'POST',
        token: adminToken,
        body: { resolutionNote: 'Resolved follow-up test lock alert', clearInspectionFlag: true },
      });
    }
    const clearLockRes = await apiJson(srv.baseUrl, '/api/security/machines/K-BLR-01/clear-inspection', {
      method: 'POST',
      token: adminToken,
      body: { notes: 'Clear inspection after test' },
    });
    assert.equal(clearLockRes.status, 200);
    assert.equal(clearLockRes.body.machine.remoteControlsRestricted, false);

    // (10) Disconnected / unavailable hardware sensor reporting vs authenticated attached sensor + offline state
    const provRes = await apiJson(srv.baseUrl, '/api/security/machines/K-BLR-03/provisioning', {
      token: adminToken,
    });
    assert.equal(provRes.status, 200);
    const deviceSecretK3: string = provRes.body.provisioning.deviceSecret;

    // Claiming enclosureOpen without attached door sensor MUST return 400 SENSOR_UNAVAILABLE (no fake sensor telemetry)
    const unattachedTelemetry = await apiJson(srv.baseUrl, '/api/machines/K-BLR-03/telemetry', {
      method: 'POST',
      headers: { 'x-ecoloop-device-secret': deviceSecretK3 },
      body: { enclosureOpen: true },
    });
    assert.equal(unattachedTelemetry.status, 400);
    assert.equal(unattachedTelemetry.body.code, 'SENSOR_UNAVAILABLE');

    // With valid HMAC-SHA256 signature & attached sensor capability, real hardware_sensor alert IS created
    const hwPayload = { sensorCapabilities: { enclosureDoorSensor: true }, enclosureOpen: true };
    const hmacSig = crypto
      .createHmac('sha256', deviceSecretK3)
      .update(JSON.stringify(hwPayload))
      .digest('hex');
    const attachedTelemetry = await apiJson(srv.baseUrl, '/api/machines/K-BLR-03/telemetry', {
      method: 'POST',
      headers: { 'x-ecoloop-device-signature': `sha256=${hmacSig}` },
      body: hwPayload,
    });
    assert.equal(attachedTelemetry.status, 200);
    assert.equal(attachedTelemetry.body.triggeredAlerts.length, 1);
    assert.equal(attachedTelemetry.body.triggeredAlerts[0].source, 'hardware_sensor');
    assert.equal(attachedTelemetry.body.triggeredAlerts[0].isSimulated, false);

    // Offline connectivity transition clearly reports offline state
    const offlineRes = await apiJson(srv.baseUrl, '/api/kiosks/K-BLR-04', {
      method: 'PATCH',
      token: adminToken,
      body: { online: false },
    });
    assert.equal(offlineRes.status, 200);
    assert.equal(offlineRes.body.kiosk.securityStatus, 'offline');

    sseAdminSec.close();
    console.log('✅ Test 12 Passed: All 10 Machine Security, Tamper Detection, Telemetry Auth & RBAC Scenarios Verified');

    // =====================================================================
    // TEST 13: AI Bag Purity Detection, Separation of Confidence vs Purity,
    //          Green/Blue Classification & Verification Workflow Integration
    // =====================================================================
    // Helper to synthesize valid PNG buffers with distinct content markers
    const makePngDataUrl = (tag: string) => {
      const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const payload = Buffer.from(tag.padEnd(40, '_'), 'utf8');
      return `data:image/png;base64,${Buffer.concat([sig, payload]).toString('base64')}`;
    };

    const cleanGreenImg = makePngDataUrl('PHOTO_CLEAN_VEG_PEELS');
    const mixedGreenImg = makePngDataUrl('PHOTO_MIXED_VEG_PLASTIC');
    const blueWithWetFoodImg = makePngDataUrl('PHOTO_BLUE_WET_LEFTOVERS');
    const failTriggerImg = makePngDataUrl('PHOTO_TRIGGER_AI_ERROR');
    const badMagicImg = `data:image/png;base64,${Buffer.from('NOT_A_VALID_PNG_FILE_CONTENT_1234567890').toString('base64')}`;

    // A. Without GEMINI_API_KEY configured, production endpoint returns 503 (never fake detections!)
    if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
      const noKeyRes = await apiJson(srv.baseUrl, '/api/ai/analyze-bag', {
        method: 'POST',
        token: adminToken,
        body: { bagColor: 'green', imageData: cleanGreenImg, measuredWeightKg: 4.2 },
      });
      assert.equal(noKeyRes.status, 503);
      assert.equal(noKeyRes.body.code, 'AI_MODEL_NOT_CONFIGURED');
    }

    // Invalid/corrupted image upload returns 400
    const invalidUploadRes = await apiJson(srv.baseUrl, '/api/ai/analyze-bag', {
      method: 'POST',
      token: adminToken,
      body: { bagColor: 'green', imageData: badMagicImg, measuredWeightKg: 4.2 },
    });
    assert.equal(invalidUploadRes.status, 400);
    assert.equal(invalidUploadRes.body.code, 'CORRUPTED_IMAGE');

    // B. Isolated server with real VisionAnalyzer adapter verifying end-to-end scenarios 1..11
    const aiDbPath = path.join(tmpDir, 'test-ai-vision.db');
    let aiSrv = await startTestServer(aiDbPath, async ({ imageBase64 }) => {
      const decodedText = Buffer.from(imageBase64, 'base64').toString('utf8');
      if (decodedText.includes('PHOTO_TRIGGER_AI_ERROR')) {
        throw new Error('Upstream vision timeout');
      }
      if (decodedText.includes('PHOTO_CLEAN_VEG_PEELS')) {
        return {
          modelUsed: 'gemini-2.5-flash',
          provider: 'test_adapter',
          rawItems: [
            { nameEn: 'Vegetable Peels', nameHi: 'सब्जी के छिलके', materialType: 'organic', confidencePct: 97, estimatedSharePct: 60 },
            { nameEn: 'Banana Peels', nameHi: 'केले के छिलके', materialType: 'organic', confidencePct: 95, estimatedSharePct: 40 },
          ],
        };
      }
      if (decodedText.includes('PHOTO_BLUE_WET_LEFTOVERS')) {
        return {
          modelUsed: 'gemini-2.5-flash',
          provider: 'test_adapter',
          rawItems: [
            { nameEn: 'Clear PET Bottle', nameHi: 'प्लास्टिक बोतल', materialType: 'plastic', confidencePct: 96, estimatedSharePct: 50 },
            { nameEn: 'Cooked Rice Food Scraps', nameHi: 'बचा खाना', materialType: 'organic', confidencePct: 92, estimatedSharePct: 50 },
          ],
        };
      }
      // PHOTO_MIXED_VEG_PLASTIC (72% organic, 28% plastic contaminant; 94% average AI confidence!)
      return {
        modelUsed: 'gemini-2.5-flash',
        provider: 'test_adapter',
        rawItems: [
          { nameEn: 'Vegetable & Fruit Scraps', nameHi: 'सब्जी व फल कचरा', materialType: 'organic', confidencePct: 96, estimatedSharePct: 72 },
          { nameEn: 'Multi-layer Plastic Wrapper', nameHi: 'प्लास्टिक रैपर', materialType: 'plastic', confidencePct: 92, estimatedSharePct: 28 },
        ],
      };
    });

    try {
      const aiAdmin = await apiJson(aiSrv.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { username: 'admin', password: 'password' },
      });
      const aiRes = await apiJson(aiSrv.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { username: 'user', password: 'password' },
      });
      const aiWorker = await apiJson(aiSrv.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { username: 'worker', password: 'password' },
      });
      const aiAdminTok = aiAdmin.body.token;
      const aiResTok = aiRes.body.token;
      const aiWorkerTok = aiWorker.body.token;

      // 1. Clean green bag -> 100% purity, 1.0x multiplier, 3.5 kg * 3 * 1.0 = ₹10.50
      const cleanScan = await apiJson(aiSrv.baseUrl, '/api/ai/analyze-bag', {
        method: 'POST',
        token: aiResTok,
        body: { bagColor: 'green', imageData: cleanGreenImg, measuredWeightKg: 3.5 },
      });
      assert.equal(cleanScan.status, 200);
      assert.equal(cleanScan.body.analysis.purityPct, 100);
      assert.equal(cleanScan.body.analysis.averageConfidencePct, 96);
      assert.equal(cleanScan.body.analysis.payoutMultiplier, 1.0);
      assert.equal(cleanScan.body.analysis.estimatedRewardInr, 10.5);

      // 2 & 3 & 7 & 8 & 9. Mixed Green bag w/ plastic contaminants (4.20 kg, 72% purity, 94% confidence!):
      // Purity (72.0%) is strictly distinct from AI Detection Confidence (94%),
      // matches 60-89% Reduced Pay (0.5x), and gives 4.20 * 3 * 0.5 = ₹6.30!
      const mixedScan = await apiJson(aiSrv.baseUrl, '/api/ai/analyze-bag', {
        method: 'POST',
        token: aiResTok,
        body: { bagColor: 'green', imageData: mixedGreenImg, measuredWeightKg: 4.2 },
      });
      assert.equal(mixedScan.status, 200);
      const ma = mixedScan.body.analysis;
      assert.equal(ma.averageConfidencePct, 94);
      assert.equal(ma.purityPct, 71.9); // 3.02 / 4.20 * 100 rounded 1dp (4.2 * 0.72 = 3.024 -> 3.02 kg)
      assert.notEqual(ma.averageConfidencePct, ma.purityPct);
      assert.equal(ma.payoutMultiplier, 0.5);
      assert.equal(ma.estimatedRewardInr, 6.3);
      assert.equal(ma.detectedItems[0].isCorrectForBag, true);
      assert.equal(ma.detectedItems[1].isCorrectForBag, false); // plastic contaminant flagged

      // 5. Switch bag color green -> blue cleanly reclassifies plastic=Accepted, organic=Contaminant!
      const reclassRes = await apiJson(aiSrv.baseUrl, '/api/ai/reclassify', {
        method: 'POST',
        token: aiResTok,
        body: {
          bagColor: 'blue',
          measuredWeightKg: 4.2,
          detectedItems: ma.detectedItems,
        },
      });
      assert.equal(reclassRes.status, 200);
      assert.equal(reclassRes.body.analysis.detectedItems[0].isCorrectForBag, false);
      assert.equal(reclassRes.body.analysis.detectedItems[1].isCorrectForBag, true);
      assert.equal(reclassRes.body.analysis.payoutMultiplier, 0); // 28% < 40% threshold
      assert.equal(reclassRes.body.analysis.estimatedRewardInr, 0);

      // 4 & 6. Blue bag with wet food waste returns distinct classification vs previous image
      const blueScan = await apiJson(aiSrv.baseUrl, '/api/ai/analyze-bag', {
        method: 'POST',
        token: aiResTok,
        body: { bagColor: 'blue', imageData: blueWithWetFoodImg, measuredWeightKg: 5.0 },
      });
      assert.equal(blueScan.status, 200);
      assert.equal(blueScan.body.analysis.purityPct, 50);
      assert.equal(blueScan.body.analysis.payoutMultiplier, 0.1);
      assert.equal(blueScan.body.analysis.estimatedRewardInr, 6); // 5.0 * 12 * 0.1 = 6.00

      // 12. Analysis error preserves clean 502 error response
      const errScan = await apiJson(aiSrv.baseUrl, '/api/ai/analyze-bag', {
        method: 'POST',
        token: aiResTok,
        body: { bagColor: 'green', imageData: failTriggerImg, measuredWeightKg: 2.0 },
      });
      assert.equal(errScan.status, 502);
      assert.equal(errScan.body.code, 'AI_ANALYSIS_FAILED');

      // 10. Visual-only scan without weighing scale marks reward null & awaiting scale,
      //     and submitting pending bag credits ₹0 to wallet until Worker physically verifies!
      const noScaleScan = await apiJson(aiSrv.baseUrl, '/api/ai/analyze-bag', {
        method: 'POST',
        token: aiResTok,
        body: { bagColor: 'green', imageData: mixedGreenImg },
      });
      assert.equal(noScaleScan.status, 200);
      assert.equal(noScaleScan.body.analysis.weightMeasurementSource, 'visual_estimate_no_scale');
      assert.equal(noScaleScan.body.analysis.estimatedRewardInr, null);

      const walletBeforeAiSubmit = (
        await apiJson(aiSrv.baseUrl, '/api/residents/RES-1042', { token: aiResTok })
      ).body.resident.walletBalance;

      const submitAiBag = await apiJson(aiSrv.baseUrl, '/api/bags', {
        method: 'POST',
        token: aiResTok,
        body: {
          residentId: 'RES-1042',
          bagColor: 'green',
          wasteCategory: ma.primaryWasteCategory,
          submittedWeightKg: 4.2,
          aiAnalysisId: ma.analysisId,
          aiEstimatedPurityPct: ma.purityPct,
          aiConfidencePct: ma.averageConfidencePct,
          aiDetectedItems: ma.detectedItems,
          aiModelUsed: ma.modelUsed,
          isWeightVerifiedByScale: false,
        },
      });
      assert.equal(submitAiBag.status, 201);
      assert.equal(submitAiBag.body.bag.status, 'pending');
      assert.equal(submitAiBag.body.bag.aiEstimatedPurityPct, ma.purityPct);

      const walletAfterAiPending = (
        await apiJson(aiSrv.baseUrl, '/api/residents/RES-1042', { token: aiResTok })
      ).body.resident.walletBalance;
      assert.equal(walletAfterAiPending, walletBeforeAiSubmit); // ZERO premature wallet credit!

      // Worker verifies the AI-submitted bag with actual measured weights -> exact ₹6.30 credited!
      const verifyAiBag = await apiJson(aiSrv.baseUrl, `/api/bags/${submitAiBag.body.bag.id}/verify`, {
        method: 'POST',
        token: aiWorkerTok,
        body: {
          measuredWeightKg: 4.2,
          acceptedWeightKg: 3.02,
          rejectedWeightKg: 1.18,
          wasteCategory: 'other',
        },
      });
      assert.equal(verifyAiBag.status, 200);
      assert.equal(verifyAiBag.body.bag.rewardCreditedAmount, 6.3);
      assert.equal(
        Number((verifyAiBag.body.newBalance - walletBeforeAiSubmit).toFixed(2)),
        6.3
      );

      // Admin updates payout bands & confirms dynamic adjustment
      const bandCfgRes = await apiJson(aiSrv.baseUrl, '/api/reward-config', {
        method: 'PATCH',
        token: aiAdminTok,
        body: {
          payoutBands: {
            fullMinPct: 90,
            fullMultiplier: 1.0,
            reducedMinPct: 60,
            reducedMultiplier: 0.6,
            lowMinPct: 40,
            lowMultiplier: 0.2,
          },
        },
      });
      assert.equal(bandCfgRes.status, 200);
      const customBandScan = await apiJson(aiSrv.baseUrl, '/api/ai/analyze-bag', {
        method: 'POST',
        token: aiResTok,
        body: { bagColor: 'green', imageData: mixedGreenImg, measuredWeightKg: 4.2 },
      });
      assert.equal(customBandScan.status, 200);
      assert.equal(customBandScan.body.analysis.payoutMultiplier, 0.6);
      assert.equal(customBandScan.body.analysis.estimatedRewardInr, 7.56); // 4.2 * 3 * 0.6 = 7.56
    } finally {
      await aiSrv.close();
    }

    console.log('✅ Test 13 Passed: All 13 AI Bag Purity Vision, Confidence vs Purity, Payout Band & Verification Scenarios Verified');

    // =====================================================================
    // TEST 14: Cloud Firestore Persistent CRUD, Multi-Instance Hydration,
    //          Batch Diffing, Security Logs & Auth Identifier Resolution
    // =====================================================================
    const sharedCollections = new Map<string, Map<string, Record<string, any>>>();
    const getColMap = (col: string) => {
      if (!sharedCollections.has(col)) sharedCollections.set(col, new Map());
      return sharedCollections.get(col)!;
    };
    const sharedMockFirestore: FirestoreLike = {
      collection(colName: string) {
        return {
          doc(id: string) {
            return {
              async get() {
                const map = getColMap(colName);
                const val = map.get(id);
                return {
                  exists: val !== undefined,
                  id,
                  data: () => (val ? structuredClone(val) : undefined),
                };
              },
              async set(data: Record<string, any>) {
                getColMap(colName).set(id, structuredClone(data));
              },
              async delete() {
                getColMap(colName).delete(id);
              },
            };
          },
          async get() {
            const map = getColMap(colName);
            return {
              docs: Array.from(map.entries()).map(([id, data]) => ({
                id,
                data: () => structuredClone(data),
              })),
            };
          },
        };
      },
      batch() {
        const ops: Array<() => void> = [];
        return {
          set(docRef: any, data: Record<string, any>) {
            ops.push(() => {
              void docRef.set(data);
            });
          },
          delete(docRef: any) {
            ops.push(() => {
              void docRef.delete();
            });
          },
          async commit() {
            for (const op of ops) op();
          },
        };
      },
      async runTransaction(fn) {
        const tx = {
          async get(docRef: any) {
            return docRef.get();
          },
          set(docRef: any, data: Record<string, any>) {
            void docRef.set(data);
          },
        };
        return fn(tx);
      },
    };

    const fbRepoA = new FirestoreRepository(sharedMockFirestore);
    const fbSrvA = await startTestServer(path.join(tmpDir, 'fb-instance-a.db'), undefined, fbRepoA);
    try {
      // Login on Instance A triggers initial Cloud Firestore seeding & collection persistence
      const fbLoginA = await apiJson(fbSrvA.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { username: 'user', password: 'password' },
      });
      assert.equal(fbLoginA.status, 200);
      const fbUserToken = fbLoginA.body.token;

      const fbAdminA = await apiJson(fbSrvA.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { username: 'admin', password: 'password' },
      });
      const fbAdminToken = fbAdminA.body.token;

      // Verify identifier resolution for short-username Firebase Auth flow
      const idLookup = await apiJson(fbSrvA.baseUrl, '/api/auth/resolve-identifier', {
        method: 'POST',
        body: { identifier: 'user' },
      });
      assert.equal(idLookup.status, 200);
      assert.equal(idLookup.body.role, 'resident');
      assert.ok(String(idLookup.body.email).includes('@'));

      // Verify Firestore normalized collections were populated
      assert.ok((await sharedMockFirestore.collection('config').doc('system_meta').get()).exists);
      assert.ok((await sharedMockFirestore.collection('residents').doc('RES-1042').get()).exists);
      assert.ok((await sharedMockFirestore.collection('kiosks').doc('K-BLR-01').get()).exists);

      // Mutate state across financial, recycling, and security collections on Instance A
      const beforeResA = await apiJson(fbSrvA.baseUrl, '/api/residents/RES-1042', { token: fbUserToken });
      const initBalA = beforeResA.body.resident.walletBalance;

      const payoutFs = await apiJson(fbSrvA.baseUrl, '/api/payouts/withdraw', {
        method: 'POST',
        token: fbUserToken,
        headers: { 'Idempotency-Key': 'fb-payout-test-1' },
        body: { residentId: 'RES-1042', amount: 150, upiId: 'priya@okicici' },
      });
      assert.equal(payoutFs.status, 201);

      const bagFs = await apiJson(fbSrvA.baseUrl, '/api/bags', {
        method: 'POST',
        token: fbUserToken,
        body: {
          residentId: 'RES-1042',
          bagColor: 'blue',
          wasteCategory: 'plastic',
          submittedWeightKg: 3.0,
          kioskName: 'Indiranagar Test Kiosk',
          verificationPhoto: 'https://firebasestorage.googleapis.com/v0/b/ecoloop/o/test.jpg',
        },
      });
      assert.equal(bagFs.status, 201);

      const secSimFs = await apiJson(fbSrvA.baseUrl, '/api/security/simulate', {
        method: 'POST',
        token: fbAdminToken,
        body: { machineId: 'K-BLR-01', threatType: 'abnormal_vibration' },
      });
      assert.equal(secSimFs.status, 201);

      // Simulate cold start on a completely separate serverless Instance B backed by same Firestore!
      const fbRepoB = new FirestoreRepository(sharedMockFirestore);
      const fbSrvB = await startTestServer(path.join(tmpDir, 'fb-instance-b.db'), undefined, fbRepoB);
      try {
        const bootOnB = await apiJson(fbSrvB.baseUrl, '/api/bootstrap', { token: fbAdminToken });
        assert.equal(bootOnB.status, 200);
        const resOnB = bootOnB.body.data.residents.find((r: any) => r.id === 'RES-1042');
        assert.equal(Number(resOnB.walletBalance.toFixed(2)), Number((initBalA - 150).toFixed(2)));
        assert.ok(
          bootOnB.body.data.payouts.some((p: any) => p.id === payoutFs.body.payout.id)
        );
        const syncedBagB = bootOnB.body.data.recyclingBags.find(
          (b: any) => b.id === bagFs.body.bag.id
        );
        assert.ok(syncedBagB);
        assert.equal(
          syncedBagB.verificationPhoto,
          'https://firebasestorage.googleapis.com/v0/b/ecoloop/o/test.jpg'
        );
        assert.ok(
          bootOnB.body.data.securityAlerts.some((a: any) => a.id === secSimFs.body.alert.id)
        );
      } finally {
        await fbSrvB.close();
      }
    } finally {
      await fbSrvA.close();
    }

    console.log('✅ Test 14 Passed: Cloud Firestore CRUD, multi-instance hydration, Storage photo URLs & auth lookup verified');

    // =====================================================================
    // TEST 15: Live Camera Capture Frame Optimization, Error Mapping & AI Pipeline
    // =====================================================================
    assert.equal(mapMediaError({ name: 'NotAllowedError' }).code, 'PERMISSION_DENIED');
    assert.equal(mapMediaError({ name: 'NotFoundError' }).code, 'NO_CAMERA');
    assert.equal(mapMediaError({ name: 'NotReadableError' }).code, 'CAMERA_IN_USE');

    // Unready video element rejects safely
    const unreadyCapture = extractOptimizedFrameFromVideo({ videoWidth: 0, videoHeight: 0 } as HTMLVideoElement);
    assert.equal(unreadyCapture.ok, false);

    // Valid active 4K stream scales down to max 1600px edge and emits JPEG compatible with /api/ai/analyze-bag
    const syntheticJpegBytes = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      Buffer.from('CAMERA_LIVE_BAG_CAPTURE_FRAME_TEST_PAYLOAD'.padEnd(256, '_'), 'utf8'),
      Buffer.from([0xff, 0xd9]),
    ]);
    const syntheticJpegDataUrl = `data:image/jpeg;base64,${syntheticJpegBytes.toString('base64')}`;
    const prevDocument = (globalThis as any).document;
    let capturedCanvasSize = { w: 0, h: 0 };
    (globalThis as any).document = {
      createElement: (tag: string) => {
        assert.equal(tag, 'canvas');
        const canvasObj: any = {
          width: 0,
          height: 0,
          getContext: () => ({
            drawImage: (_v: any, _x: number, _y: number, w: number, h: number) => {
              capturedCanvasSize = { w, h };
            },
          }),
          toDataURL: (mime: string) => {
            assert.equal(mime, 'image/jpeg');
            return syntheticJpegDataUrl;
          },
        };
        return canvasObj;
      },
    };
    let camFrameDataUrl = '';
    try {
      const cap = extractOptimizedFrameFromVideo({ videoWidth: 3840, videoHeight: 2160 } as HTMLVideoElement);
      assert.equal(cap.ok, true);
      if (cap.ok) {
        assert.equal(cap.photo.width, 1600);
        assert.equal(cap.photo.height, 900);
        assert.equal(capturedCanvasSize.w, 1600);
        assert.equal(capturedCanvasSize.h, 900);
        assert.equal(cap.photo.mimeType, 'image/jpeg');
        assert.ok(cap.photo.fileName.startsWith('bag-camera-') && cap.photo.fileName.endsWith('.jpg'));
        assert.ok(cap.photo.byteSize >= 128);
        camFrameDataUrl = cap.photo.dataUrl;
      }
    } finally {
      if (prevDocument === undefined) {
        delete (globalThis as any).document;
      } else {
        (globalThis as any).document = prevDocument;
      }
    }

    const camAiSrv = await startTestServer(path.join(tmpDir, 'cam-ai-test.db'), async ({ bagColor }) => ({
      modelUsed: 'gemini-2.5-flash',
      provider: 'test_adapter',
      rawItems: [
        {
          nameEn: 'Clean Vegetable Peels',
          nameHi: 'सब्जियों के छिलके',
          materialType: 'organic',
          confidencePct: 93,
          estimatedSharePct: 100,
        },
      ],
      advisoryNote: `Verified live camera frame for ${bagColor} bag`,
    }));
    try {
      const camLogin = await apiJson(camAiSrv.baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { username: 'user', password: 'password' },
      });
      const camAiRes = await apiJson(camAiSrv.baseUrl, '/api/ai/analyze-bag', {
        method: 'POST',
        token: camLogin.body.token,
        body: {
          imageData: camFrameDataUrl,
          mimeType: 'image/jpeg',
          bagColor: 'green',
          measuredWeightKg: 2.5,
        },
      });
      assert.equal(camAiRes.status, 200);
      assert.equal(camAiRes.body.analysis.purityPct, 100);
      assert.equal(camAiRes.body.analysis.bagColor, 'green');
    } finally {
      await camAiSrv.close();
    }

    console.log('✅ Test 15 Passed: Live camera frame capture, JPEG scaling, media error mapping & AI integration verified');

    // 3. Logout on Device A does NOT log out Device B!
    await apiJson(srv.baseUrl, '/api/auth/logout', { method: 'POST', token: devAToken });
    const devAAfterLogout = await apiJson(srv.baseUrl, '/api/auth/me', { token: devAToken });
    const devBAfterALogout = await apiJson(srv.baseUrl, '/api/auth/me', { token: devBToken });
    assert.equal(devAAfterLogout.status, 401);
    assert.equal(devBAfterALogout.status, 200);

    console.log('✅ Test 9 Passed: Complaints lifecycle, DB ledger immutability triggers, and per-device logout verified\n');
    console.log('🎉 ALL 15 MANDATORY MULTI-DEVICE, SECURITY, RECYCLING, LEADERBOARD, MACHINE TAMPER, AI PURITY, FIREBASE & CAMERA TESTS PASSED!');
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runAllTests().catch((err) => {
  console.error('❌ Test Suite Failed:', err);
  process.exit(1);
});
