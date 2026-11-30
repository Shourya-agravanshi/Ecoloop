import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createApp } from './app';
import { BackendDatabase } from './db';

async function startTestServer(dbPath: string): Promise<{
  baseUrl: string;
  db: BackendDatabase;
  close: () => Promise<void>;
}> {
  const db = new BackendDatabase(dbPath);
  const app = createApp(db);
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
    // 4.75 kg × ₹12/kg (Blue) × 1.0 (Full Pay) = ₹57.00
    assert.equal(verifyRes.body.bag.rewardCreditedAmount, 57);
    assert.equal(Number((verifyRes.body.newBalance - walletBeforeBags).toFixed(2)), 57);
    await sseB3.waitForEvent('bag_verified');

    // Device B confirms synced balance
    const devBWallet = await apiJson(srv.baseUrl, '/api/residents/RES-1042', { token: devBToken });
    assert.equal(devBWallet.body.resident.walletBalance, verifyRes.body.newBalance);

    // 4. Reverification applies exact delta (4.5 kg × ₹12 × 1.0 = ₹54 -> delta -₹3.00)
    const reverifyRes = await apiJson(srv.baseUrl, `/api/bags/${createdBagId}/verify`, {
      method: 'POST',
      token: adminToken,
      body: {
        measuredWeightKg: 5.0,
        acceptedWeightKg: 4.5,
        rejectedWeightKg: 0.5,
        wasteCategory: 'plastic',
      },
    });
    assert.equal(reverifyRes.status, 200);
    assert.equal(reverifyRes.body.bag.purityPct, 90);
    assert.equal(reverifyRes.body.bag.rewardCreditedAmount, 54);
    assert.equal(Number((reverifyRes.body.newBalance - verifyRes.body.newBalance).toFixed(2)), -3);

    // 5. Low-purity verified bag (60% -> 0.5× Half Pay: 1.2kg × ₹12 × 0.5 = ₹7.20)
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
    assert.equal(lowVerify.body.bag.rewardCreditedAmount, 7.2);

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

    // 3. Logout on Device A does NOT log out Device B!
    await apiJson(srv.baseUrl, '/api/auth/logout', { method: 'POST', token: devAToken });
    const devAAfterLogout = await apiJson(srv.baseUrl, '/api/auth/me', { token: devAToken });
    const devBAfterALogout = await apiJson(srv.baseUrl, '/api/auth/me', { token: devBToken });
    assert.equal(devAAfterLogout.status, 401);
    assert.equal(devBAfterALogout.status, 200);

    console.log('✅ Test 9 Passed: Complaints lifecycle, DB ledger immutability triggers, and per-device logout verified\n');
    console.log('🎉 ALL 10 MANDATORY MULTI-DEVICE, SECURITY & RECYCLING PERFORMANCE TESTS PASSED!');
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runAllTests().catch((err) => {
  console.error('❌ Test Suite Failed:', err);
  process.exit(1);
});
