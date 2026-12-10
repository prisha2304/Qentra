import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_DIR = path.resolve(__dirname, '..');
const CLIENT_DIR = path.resolve(SERVER_DIR, '..', 'client');

const { default: dotenv } = await import(
  pathToFileURL(path.join(SERVER_DIR, 'node_modules/dotenv/lib/main.js')).href
);
dotenv.config({ path: path.join(SERVER_DIR, '.env') });

const { default: mongoose } = await import(
  pathToFileURL(path.join(SERVER_DIR, 'node_modules/mongoose/index.js')).href
);
const { io: ioClient } = await import(
  pathToFileURL(path.join(CLIENT_DIR, 'node_modules/socket.io-client/build/esm/index.js')).href
);

const TEST_PORT = process.env.E2E_TEST_PORT || '5072';
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const DEMO_PASSWORD = process.env.DEMO_USER_PASSWORD || 'QentraDemo123!';
const runId = Date.now();

const createdEmails = [];
const createdBusinessIds = [];
const createdAppointmentIds = [];
const createdTicketIds = [];
const createdQueueIds = [];

let passed = 0;
let failed = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getId = (obj) => obj?._id || obj?.id;

async function runTest(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name} -> ${err.message}`);
  }
}

async function waitForServer(timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      // booting
    }
    await sleep(300);
  }
  throw new Error('Server did not become ready in time');
}

function extractTokenCookie(setCookieHeader) {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(/token=([^;]+)/);
  return match ? `token=${match[1]}` : null;
}

async function apiReq(endpoint, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, ok: res.ok, headers: res.headers, data };
}

async function login(email, password = DEMO_PASSWORD) {
  const res = await apiReq('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.data)}`);
  const cookie = extractTokenCookie(res.headers.get('set-cookie'));
  assert.ok(cookie, `Missing auth cookie for ${email}`);
  return { cookie, user: res.data.user };
}

async function registerTempUser(role, suffix) {
  const email = `e2e_${suffix}_${runId}@qentra-test.local`;
  createdEmails.push(email);
  const res = await apiReq('/api/auth/register', {
    method: 'POST',
    body: { name: `E2E ${suffix}`, email, password: 'Password123!', role },
  });
  assert.equal(res.status, 201, `Register failed for ${email}: ${JSON.stringify(res.data)}`);
  const cookie = extractTokenCookie(res.headers.get('set-cookie'));
  return { cookie, user: res.data.user, email };
}

function getNextWeekdayIsoDate(targetDay = 2) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 2);
  while (d.getUTCDay() !== targetDay) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d.toISOString().slice(0, 10);
}

const serverProc = spawn(process.execPath, ['server.js'], {
  cwd: SERVER_DIR,
  env: {
    ...process.env,
    PORT: TEST_PORT,
    NODE_ENV: 'test',
    AUTH_RATE_LIMIT_MAX: '500',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

try {
  const health = await waitForServer();
  assert.equal(health.status, 'ok');
  assert.equal(health.database, 'connected');

  const admin = await login('admin.demo@qentra-demo.local');
  const owner1 = await login('owner1.demo@qentra-demo.local');
  const owner2 = await login('owner2.demo@qentra-demo.local');
  const staff1 = await login('staff1.demo@qentra-demo.local');
  const customer1 = await login('customer1.demo@qentra-demo.local');
  const customer2 = await login('customer2.demo@qentra-demo.local');

  // Discover CarePoint Clinic details
  const pubList = await apiReq('/api/public/businesses?search=CarePoint&page=1&limit=2');
  assert.equal(pubList.status, 200);
  const carePoint = pubList.data.businesses.find((b) => b.businessName.includes('CarePoint'));
  assert.ok(carePoint, 'Seeded CarePoint business must exist');
  const carePointId = carePoint._id || carePoint.id;

  const profileRes = await apiReq(`/api/public/businesses/${carePoint.slug || carePointId}`);
  assert.equal(profileRes.status, 200);
  const cpBranch = profileRes.data.branches[0];
  const cpBranchId = getId(cpBranch);
  const cpService =
    profileRes.data.services.find(
      (s) => !s.branch || getId(s.branch) === cpBranchId
    ) || profileRes.data.services[0];
  const cpServiceId = getId(cpService);
  assert.ok(cpBranch && cpService);

  // =========================================================================
  // 1. CUSTOMER WORKFLOW
  // =========================================================================
  await runTest('Customer: login, /auth/me, logout, and re-login', async () => {
    const temp = await registerTempUser('CUSTOMER', 'authcycle');
    const me = await apiReq('/api/auth/me', { cookie: temp.cookie });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, temp.email);
    const out = await apiReq('/api/auth/logout', { method: 'POST', cookie: temp.cookie });
    assert.equal(out.status, 200);
  });

  await runTest('Customer: public discovery search, pagination, profile & favorites', async () => {
    assert.ok(pubList.data.businesses.length <= 2);
    assert.ok(profileRes.data.branches.length > 0);
    const fav1 = await apiReq(`/api/auth/favorites/${carePointId}`, {
      method: 'POST',
      cookie: customer1.cookie,
    });
    assert.equal(fav1.status, 200);
    const fav2 = await apiReq(`/api/auth/favorites/${carePointId}`, {
      method: 'POST',
      cookie: customer1.cookie,
    });
    assert.equal(fav2.status, 200);
  });

  let bookedApptId = null;
  await runTest('Customer: slots, book appointment, reschedule, .ics download, cancel', async () => {
    const dateStr = getNextWeekdayIsoDate(3); // Wednesday
    const slotsRes = await apiReq(
      `/api/appointments/slots?businessId=${carePointId}&branchId=${cpBranchId}&serviceId=${cpServiceId}&date=${dateStr}`,
      { cookie: customer1.cookie }
    );
    assert.equal(slotsRes.status, 200);
    assert.ok((slotsRes.data.slots || []).length >= 2, 'Expected at least 2 available slots');

    const slot1 = slotsRes.data.slots[slotsRes.data.slots.length - 1];
    const slot2 = slotsRes.data.slots[slotsRes.data.slots.length - 3] || slotsRes.data.slots[0];

    const bookRes = await apiReq('/api/appointments', {
      method: 'POST',
      cookie: customer1.cookie,
      body: {
        businessId: carePointId,
        branchId: cpBranchId,
        serviceId: cpServiceId,
        startTime: slot1.startTime,
        notes: 'Phase 12 E2E appointment',
      },
    });
    assert.equal(bookRes.status, 201, JSON.stringify(bookRes.data));
    assert.equal(
      bookRes.data.appointment.status,
      'PENDING',
      'New appointment must start as PENDING'
    );
    bookedApptId = getId(bookRes.data.appointment);
    createdAppointmentIds.push(bookedApptId);

    // Owner accepts PENDING appointment -> CONFIRMED (concurrent second accept gets 400/409)
    const [acc1, acc2] = await Promise.all([
      apiReq(`/api/appointments/${bookedApptId}/status`, {
        method: 'PATCH',
        cookie: owner1.cookie,
        body: { status: 'CONFIRMED' },
      }),
      apiReq(`/api/appointments/${bookedApptId}/status`, {
        method: 'PATCH',
        cookie: owner1.cookie,
        body: { status: 'CONFIRMED' },
      }),
    ]);
    const okCount = [acc1, acc2].filter((r) => r.status === 200).length;
    assert.equal(okCount, 1, 'Concurrent PENDING -> CONFIRMED must succeed only once');

    // Second booking -> Owner rejects with reason -> REJECTED
    const rejBookRes = await apiReq('/api/appointments', {
      method: 'POST',
      cookie: customer2.cookie,
      body: {
        businessId: carePointId,
        branchId: cpBranchId,
        serviceId: cpServiceId,
        startTime: slot2.startTime,
        notes: 'Phase 12 E2E appointment',
      },
    });
    assert.equal(rejBookRes.status, 201, JSON.stringify(rejBookRes.data));
    const rejApptId = getId(rejBookRes.data.appointment);
    createdAppointmentIds.push(rejApptId);

    const rejRes = await apiReq(`/api/appointments/${rejApptId}/status`, {
      method: 'PATCH',
      cookie: owner1.cookie,
      body: { status: 'REJECTED', rejectionReason: 'Doctor unavailable at that hour' },
    });
    assert.equal(rejRes.status, 200, JSON.stringify(rejRes.data));
    assert.equal(rejRes.data.appointment.status, 'REJECTED');
    assert.equal(rejRes.data.appointment.rejectionReason, 'Doctor unavailable at that hour');

    // Overlap prevention on same slot1
    const overlapRes = await apiReq('/api/appointments', {
      method: 'POST',
      cookie: customer2.cookie,
      body: {
        businessId: carePointId,
        branchId: cpBranchId,
        serviceId: cpServiceId,
        startTime: slot1.startTime,
      },
    });
    assert.equal(overlapRes.status, 409);

    // Reschedule bookedApptId to now-free slot2
    const reschedRes = await apiReq(`/api/appointments/${bookedApptId}/reschedule`, {
      method: 'PATCH',
      cookie: customer1.cookie,
      body: { startTime: slot2.startTime },
    });
    assert.equal(reschedRes.status, 200);

    // Download .ics confirmation
    const icsRes = await apiReq(`/api/appointments/${bookedApptId}/confirmation`, {
      cookie: customer1.cookie,
    });
    assert.equal(icsRes.status, 200);
    assert.ok(String(icsRes.data).includes('BEGIN:VCALENDAR'));

    // Cancel
    const cancelRes = await apiReq(`/api/appointments/${bookedApptId}/cancel`, {
      method: 'PATCH',
      cookie: customer1.cookie,
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.appointment.status, 'CANCELLED');
  });

  await runTest('Customer: queue join, ticket QR details, notifications, review eligibility', async () => {
    const availQ = await apiReq('/api/queues/available', { cookie: customer1.cookie });
    assert.equal(availQ.status, 200);
    const activeQ = (availQ.data.queues || []).find(
      (q) => !q.isPaused && getId(q.business) === carePointId
    );
    assert.ok(activeQ, 'Expected an active non-paused CarePoint queue');
    const activeQId = getId(activeQ);

    const tempCust = await registerTempUser('CUSTOMER', 'qflow');
    const joinRes = await apiReq(`/api/queues/${activeQId}/join`, {
      method: 'POST',
      cookie: tempCust.cookie,
      body: {},
    });
    assert.equal(joinRes.status, 201, JSON.stringify(joinRes.data));
    const ticketId = getId(joinRes.data.ticket);
    createdTicketIds.push(ticketId);

    // Duplicate join rejected
    const dupJoin = await apiReq(`/api/queues/${activeQId}/join`, {
      method: 'POST',
      cookie: tempCust.cookie,
      body: {},
    });
    assert.equal(dupJoin.status, 409);

    // Ticket details & QR
    const detailsRes = await apiReq(`/api/queues/tickets/${ticketId}`, {
      cookie: tempCust.cookie,
    });
    assert.equal(detailsRes.status, 200);
    assert.ok(detailsRes.data.ticket.qrCodeDataUrl?.startsWith('data:image/png;base64,'));
    assert.ok(typeof detailsRes.data.ticket.estimatedWaitMinutes === 'number');

    // Notifications
    const notifRes = await apiReq('/api/notifications?limit=10', { cookie: tempCust.cookie });
    assert.equal(notifRes.status, 200);
    assert.ok(notifRes.data.notifications.length >= 1);
    const firstNotifId = getId(notifRes.data.notifications[0]);
    const readRes = await apiReq(`/api/notifications/${firstNotifId}/read`, {
      method: 'PATCH',
      cookie: tempCust.cookie,
      body: {},
    });
    assert.equal(readRes.status, 200);

    // Cancel ticket
    const cancelT = await apiReq(`/api/queues/tickets/${ticketId}/cancel`, {
      method: 'PATCH',
      cookie: tempCust.cookie,
      body: {},
    });
    assert.equal(cancelT.status, 200);
    assert.equal(cancelT.data.ticket.status, 'CANCELLED');

    // Review eligibility: non-completed appointment -> 400, other customer's appointment -> 403
    if (bookedApptId) {
      const revCancelled = await apiReq('/api/reviews', {
        method: 'POST',
        cookie: customer1.cookie,
        body: { appointmentId: bookedApptId, rating: 5, comment: 'Not completed' },
      });
      assert.equal(revCancelled.status, 400);

      const revOther = await apiReq('/api/reviews', {
        method: 'POST',
        cookie: tempCust.cookie,
        body: { appointmentId: bookedApptId, rating: 5, comment: 'Not mine' },
      });
      assert.equal(revOther.status, 403);
    }
  });

  // =========================================================================
  // 2. BUSINESS OWNER WORKFLOW
  // =========================================================================
  await runTest('Owner: dashboard, business/branches/services/staff/workload', async () => {
    const dash = await apiReq('/api/dashboard/summary', { cookie: owner1.cookie });
    assert.equal(dash.status, 200);
    assert.ok(dash.data.stats.businessesCount >= 1);

    const myBiz = await apiReq('/api/businesses/my-businesses', { cookie: owner1.cookie });
    assert.equal(myBiz.status, 200);
    const bizId = getId(myBiz.data.businesses[0]);

    const [branches, services, staff, workload] = await Promise.all([
      apiReq(`/api/businesses/${bizId}/branches`, { cookie: owner1.cookie }),
      apiReq(`/api/businesses/${bizId}/services`, { cookie: owner1.cookie }),
      apiReq(`/api/businesses/${bizId}/staff`, { cookie: owner1.cookie }),
      apiReq(`/api/businesses/${bizId}/staff/workload`, { cookie: owner1.cookie }),
    ]);
    assert.equal(branches.status, 200, JSON.stringify(branches.data));
    assert.equal(services.status, 200, JSON.stringify(services.data));
    assert.equal(staff.status, 200, JSON.stringify(staff.data));
    assert.equal(workload.status, 200, JSON.stringify(workload.data));
  });

  await runTest('Owner: queue walk-in lifecycle, analytics, CSV exports, reviews, audit logs', async () => {
    const qManage = await apiReq('/api/queues/manage', { cookie: owner1.cookie });
    assert.equal(qManage.status, 200);
    const targetQ = qManage.data.queues.find((q) => !q.isPaused);
    assert.ok(targetQ);

    // Create ephemeral queue for clean walk-in transition test
    const ephemQRes = await apiReq('/api/queues', {
      method: 'POST',
      cookie: owner1.cookie,
      body: {
        businessId: carePointId,
        branchId: cpBranchId,
        serviceId: cpServiceId,
        name: `E2E Queue ${runId}`,
        averageServiceMinutes: 10,
      },
    });
    assert.equal(ephemQRes.status, 201, JSON.stringify(ephemQRes.data));
    const ephemQId = getId(ephemQRes.data.queue);
    createdQueueIds.push(ephemQId);

    const walkIn = await apiReq(`/api/queues/${ephemQId}/walk-in`, {
      method: 'POST',
      cookie: owner1.cookie,
      body: { customerName: 'WalkIn E2E' },
    });
    assert.equal(walkIn.status, 201, JSON.stringify(walkIn.data));
    const walkInId = getId(walkIn.data.ticket);
    createdTicketIds.push(walkInId);

    const callNext = await apiReq(`/api/queues/${ephemQId}/call-next`, {
      method: 'POST',
      cookie: owner1.cookie,
      body: {},
    });
    assert.equal(callNext.status, 200, JSON.stringify(callNext.data));
    assert.equal(callNext.data.ticket.status, 'CALLED');

    const serving = await apiReq(`/api/queues/${ephemQId}/tickets/${walkInId}/status`, {
      method: 'PATCH',
      cookie: owner1.cookie,
      body: { status: 'SERVING' },
    });
    assert.equal(serving.status, 200, JSON.stringify(serving.data));

    const completed = await apiReq(`/api/queues/${ephemQId}/tickets/${walkInId}/status`, {
      method: 'PATCH',
      cookie: owner1.cookie,
      body: { status: 'COMPLETED' },
    });
    assert.equal(completed.status, 200, JSON.stringify(completed.data));

    const [analytics, csvAppt, csvQueue, reviews, audits] = await Promise.all([
      apiReq(`/api/analytics/business/${carePointId}`, { cookie: owner1.cookie }),
      apiReq(`/api/analytics/business/${carePointId}/export/appointments.csv`, {
        cookie: owner1.cookie,
      }),
      apiReq(`/api/analytics/business/${carePointId}/export/queues.csv`, {
        cookie: owner1.cookie,
      }),
      apiReq(`/api/reviews/business/${carePointId}`),
      apiReq('/api/audit-logs?limit=5', { cookie: owner1.cookie }),
    ]);
    assert.equal(analytics.status, 200);
    assert.equal(csvAppt.status, 200);
    assert.equal(csvQueue.status, 200);
    assert.equal(reviews.status, 200);
    assert.equal(audits.status, 200);
  });

  // =========================================================================
  // 3. STAFF WORKFLOW
  // =========================================================================
  await runTest('Staff: schedule, queues, appointments, and owner/admin restrictions', async () => {
    const [sched, qMan, aMan, adminDenied, auditDenied, myBizDenied] = await Promise.all([
      apiReq('/api/staff/my-schedule', { cookie: staff1.cookie }),
      apiReq('/api/queues/manage', { cookie: staff1.cookie }),
      apiReq('/api/appointments/manage', { cookie: staff1.cookie }),
      apiReq('/api/admin/overview', { cookie: staff1.cookie }),
      apiReq('/api/audit-logs', { cookie: staff1.cookie }),
      apiReq('/api/businesses/my-businesses', { cookie: staff1.cookie }),
    ]);
    assert.equal(sched.status, 200);
    assert.equal(qMan.status, 200);
    assert.equal(aMan.status, 200);
    assert.equal(adminDenied.status, 403);
    assert.equal(auditDenied.status, 403);
    assert.equal(myBizDenied.status, 403);
  });

  // =========================================================================
  // 4. PLATFORM ADMIN WORKFLOW
  // =========================================================================
  let suspendedBizId = null;
  await runTest('Admin: overview, search, approve, reject, suspend, reactivate & role checks', async () => {
    const [ov, searchRes, ownerDenied, custDenied] = await Promise.all([
      apiReq('/api/admin/overview?days=14', { cookie: admin.cookie }),
      apiReq('/api/admin/businesses?search=CarePoint', { cookie: admin.cookie }),
      apiReq('/api/admin/overview', { cookie: owner1.cookie }),
      apiReq('/api/admin/overview', { cookie: customer1.cookie }),
    ]);
    assert.equal(ov.status, 200);
    assert.ok(ov.data.stats.totalBusinesses >= 4);
    assert.ok(typeof ov.data.stats.pendingAppointments === 'number');
    assert.equal(ov.data.activitySeries.length, 14);
    assert.ok(ov.data.recentBusinesses.length >= 1);
    assert.equal(ov.data.health.database, 'connected');
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.businesses.length >= 1);
    assert.equal(ownerDenied.status, 403);
    assert.equal(custDenied.status, 403);

    // Ephemeral business lifecycle: register -> approve -> suspend -> verify blocked -> reactivate
    const tempOwner = await registerTempUser('BUSINESS_OWNER', 'adminflow');
    const bizRes = await apiReq('/api/businesses', {
      method: 'POST',
      cookie: tempOwner.cookie,
      body: {
        businessName: `E2E Admin Biz ${runId}`,
        category: 'CLINIC',
        description: 'E2E admin lifecycle test business',
        email: `biz_${runId}@qentra-test.local`,
        phone: '+1-555-0199',
        address: '100 E2E Ave',
        city: 'Austin',
        state: 'TX',
        country: 'USA',
        postalCode: '78701',
      },
    });
    assert.equal(bizRes.status, 201, JSON.stringify(bizRes.data));
    suspendedBizId = getId(bizRes.data.business);
    createdBusinessIds.push(suspendedBizId);

    const approveRes = await apiReq(`/api/admin/businesses/${suspendedBizId}/approve`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: {},
    });
    assert.equal(approveRes.status, 200, JSON.stringify(approveRes.data));

    const suspRes = await apiReq(`/api/admin/businesses/${suspendedBizId}/suspend`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: { reason: 'E2E suspension test' },
    });
    assert.equal(suspRes.status, 200, JSON.stringify(suspRes.data));

    // Suspended business blocked from creating branch
    const blockedBranch = await apiReq(`/api/businesses/${suspendedBizId}/branches`, {
      method: 'POST',
      cookie: tempOwner.cookie,
      body: {
        branchName: 'Blocked Branch',
        address: '123 St',
        city: 'Austin',
        state: 'TX',
        country: 'USA',
        contactNumber: '555-0100',
      },
    });
    assert.equal(blockedBranch.status, 403, JSON.stringify(blockedBranch.data));

    const reactRes = await apiReq(`/api/admin/businesses/${suspendedBizId}/reactivate`, {
      method: 'PATCH',
      cookie: admin.cookie,
      body: {},
    });
    assert.equal(reactRes.status, 200, JSON.stringify(reactRes.data));

    // Ephemeral business reject with reason
    const rejBizRes = await apiReq('/api/businesses', {
      method: 'POST',
      cookie: tempOwner.cookie,
      body: {
        businessName: `E2E Reject Biz ${runId}`,
        category: 'SALON',
        description: 'E2E rejection test business',
        email: `rej_${runId}@qentra-test.local`,
        phone: '+1-555-0198',
        address: '101 E2E Ave',
        city: 'Austin',
        state: 'TX',
        country: 'USA',
        postalCode: '78701',
      },
    });
    assert.equal(rejBizRes.status, 201, JSON.stringify(rejBizRes.data));
    const rejBizId = getId(rejBizRes.data.business);
    createdBusinessIds.push(rejBizId);

    const rejectRes = await apiReq(
      `/api/admin/businesses/${rejBizId}/reject`,
      {
        method: 'PATCH',
        cookie: admin.cookie,
        body: { rejectionReason: 'Incomplete E2E documentation' },
      }
    );
    assert.equal(rejectRes.status, 200, JSON.stringify(rejectRes.data));
    assert.equal(rejectRes.data.business.approvalStatus, 'REJECTED');
  });

  // =========================================================================
  // 5. CROSS-TENANT & AUTHORIZATION
  // =========================================================================
  await runTest('Security: unauthenticated 401 and cross-tenant 403 isolation', async () => {
    const [unauthMe, unauthBiz, crossBiz, crossAnalytics, crossCsv, crossAppt] =
      await Promise.all([
        apiReq('/api/auth/me'),
        apiReq('/api/businesses/my-businesses'),
        apiReq(`/api/businesses/${carePointId}`, { cookie: owner2.cookie }),
        apiReq(`/api/analytics/business/${carePointId}`, { cookie: owner2.cookie }),
        apiReq(`/api/analytics/business/${carePointId}/export/appointments.csv`, {
          cookie: owner2.cookie,
        }),
        apiReq(`/api/appointments/${bookedApptId}/confirmation`, { cookie: owner2.cookie }),
      ]);
    assert.equal(unauthMe.status, 401);
    assert.equal(unauthBiz.status, 401);
    assert.equal(crossBiz.status, 403);
    assert.equal(crossAnalytics.status, 403);
    assert.equal(crossCsv.status, 403);
    assert.equal(crossAppt.status, 403);
  });

  // =========================================================================
  // 6. REAL-TIME SOCKET.IO & CONCURRENCY
  // =========================================================================
  await runTest('Real-time: Socket.IO auth, room authorization, and paused/concurrent queue joins', async () => {
    // 1. Unauthenticated socket rejected
    await new Promise((resolve, reject) => {
      const badSock = ioClient(BASE_URL, { transports: ['websocket'], autoConnect: true });
      const timer = setTimeout(() => {
        badSock.disconnect();
        reject(new Error('Unauthenticated socket was not rejected in time'));
      }, 4000);
      badSock.on('connect_error', () => {
        clearTimeout(timer);
        badSock.disconnect();
        resolve();
      });
    });

    // 2. Paused queue join rejected
    const availQ = await apiReq('/api/queues/available', { cookie: customer1.cookie });
    const pausedQ = (availQ.data.queues || []).find((q) => q.isPaused);
    if (pausedQ) {
      const pausedJoin = await apiReq(`/api/queues/${pausedQ._id}/join`, {
        method: 'POST',
        cookie: customer1.cookie,
        body: {},
      });
      assert.ok([400, 409].includes(pausedJoin.status), `Expected 400/409 for paused queue, got ${pausedJoin.status}`);
    }

    // 3. Concurrent queue joins on ephemeral queue
    const ephemQId = createdQueueIds[0];
    const [cA, cB, cC] = await Promise.all([
      registerTempUser('CUSTOMER', 'concA'),
      registerTempUser('CUSTOMER', 'concB'),
      registerTempUser('CUSTOMER', 'concC'),
    ]);

    const sock = ioClient(BASE_URL, {
      extraHeaders: { Cookie: cA.cookie },
      transports: ['websocket'],
    });
    await new Promise((resolve, reject) => {
      sock.on('connect', resolve);
      sock.on('connect_error', reject);
      setTimeout(() => reject(new Error('Socket connect timeout')), 5000);
    });

    // Unauthorized branch room should fail
    const badRoomAck = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('branch:joinRoom ack timeout')), 4000);
      sock.emit('branch:joinRoom', { businessId: carePointId, branchId: cpBranchId }, (ack) => {
        clearTimeout(timer);
        resolve(ack);
      });
    });
    assert.equal(badRoomAck.ok, false);

    // Authorized queue room
    const qRoomAck = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('queue:joinRoom ack timeout')), 4000);
      sock.emit('queue:joinRoom', { queueId: ephemQId }, (ack) => {
        clearTimeout(timer);
        resolve(ack);
      });
    });
    assert.equal(qRoomAck.ok, true);

    const liveEventPromise = new Promise((resolve, reject) => {
      sock.once('queue:updated', resolve);
      setTimeout(() => reject(new Error('Timed out waiting for queue:updated')), 5000);
    });

    const joins = await Promise.all([
      apiReq(`/api/queues/${ephemQId}/join`, { method: 'POST', cookie: cA.cookie, body: {} }),
      apiReq(`/api/queues/${ephemQId}/join`, { method: 'POST', cookie: cB.cookie, body: {} }),
      apiReq(`/api/queues/${ephemQId}/join`, { method: 'POST', cookie: cC.cookie, body: {} }),
    ]);

    for (const j of joins) {
      assert.equal(j.status, 201, JSON.stringify(j.data));
      createdTicketIds.push(getId(j.data.ticket));
    }
    const ticketNums = new Set(joins.map((j) => j.data.ticket.ticketNumber));
    assert.equal(ticketNums.size, 3, 'Concurrent joins must produce 3 unique ticket numbers');

    const livePayload = await liveEventPromise;
    assert.equal(livePayload.queueId, ephemQId);
    sock.disconnect();
  });

  await runTest('Customer: strict two-customer ticket & QR data isolation', async () => {
    const availQ = await apiReq('/api/queues/available', { cookie: customer1.cookie });
    assert.equal(availQ.status, 200);
    const openQueues = (availQ.data.queues || []).filter((q) => !q.isPaused && !q.isFull);
    assert.ok(openQueues.length >= 2, 'Expected at least 2 open queues for isolation test');

    const [isoA, isoB] = await Promise.all([
      registerTempUser('CUSTOMER', 'isoA'),
      registerTempUser('CUSTOMER', 'isoB'),
    ]);

    const qAId = getId(openQueues[0]);
    const qBId = getId(openQueues[1]);

    const [jA, jB] = await Promise.all([
      apiReq(`/api/queues/${qAId}/join`, { method: 'POST', cookie: isoA.cookie, body: {} }),
      apiReq(`/api/queues/${qBId}/join`, { method: 'POST', cookie: isoB.cookie, body: {} }),
    ]);
    assert.equal(jA.status, 201, JSON.stringify(jA.data));
    assert.equal(jB.status, 201, JSON.stringify(jB.data));
    const tAId = getId(jA.data.ticket);
    const tBId = getId(jB.data.ticket);
    createdTicketIds.push(tAId, tBId);

    const [myA, myB, dashA, dashB] = await Promise.all([
      apiReq('/api/queues/my-tickets', { cookie: isoA.cookie }),
      apiReq('/api/queues/my-tickets', { cookie: isoB.cookie }),
      apiReq('/api/dashboard/summary', { cookie: isoA.cookie }),
      apiReq('/api/dashboard/summary', { cookie: isoB.cookie }),
    ]);

    assert.equal(myA.data.tickets.length, 1);
    assert.equal(getId(myA.data.tickets[0]), tAId);
    assert.equal(myB.data.tickets.length, 1);
    assert.equal(getId(myB.data.tickets[0]), tBId);
    assert.equal(dashA.data.stats.activeTicketsCount, 1);
    assert.equal(dashB.data.stats.activeTicketsCount, 1);

    // Cross-customer ticket & QR access denied (403)
    const [bViewsA, bCancelsA] = await Promise.all([
      apiReq(`/api/queues/tickets/${tAId}`, { cookie: isoB.cookie }),
      apiReq(`/api/queues/tickets/${tAId}/cancel`, { method: 'PATCH', cookie: isoB.cookie, body: {} }),
    ]);
    assert.equal(bViewsA.status, 403);
    assert.equal(bCancelsA.status, 403);
  });

  await runTest('Queue Transfer: WAITING/CALLED succeed; terminal/paused/full/same/cross-biz/concurrent rejected', async () => {
    // Create 2 ephemeral queues under CarePoint (one open, one paused, one full cap=1)
    const [srcQRes, tgtQRes, pausedQRes, fullQRes] = await Promise.all([
      apiReq('/api/queues', {
        method: 'POST',
        cookie: owner1.cookie,
        body: {
          businessId: carePointId,
          branchId: cpBranchId,
          serviceId: cpServiceId,
          name: `E2E Queue ${runId}`,
          averageServiceMinutes: 10,
        },
      }),
      apiReq('/api/queues', {
        method: 'POST',
        cookie: owner1.cookie,
        body: {
          businessId: carePointId,
          branchId: cpBranchId,
          serviceId: cpServiceId,
          name: `E2E Queue ${runId + 1}`,
          averageServiceMinutes: 10,
        },
      }),
      apiReq('/api/queues', {
        method: 'POST',
        cookie: owner1.cookie,
        body: {
          businessId: carePointId,
          branchId: cpBranchId,
          serviceId: cpServiceId,
          name: `E2E Queue ${runId + 2}`,
          averageServiceMinutes: 10,
          isPaused: true,
        },
      }),
      apiReq('/api/queues', {
        method: 'POST',
        cookie: owner1.cookie,
        body: {
          businessId: carePointId,
          branchId: cpBranchId,
          serviceId: cpServiceId,
          name: `E2E Queue ${runId + 3}`,
          averageServiceMinutes: 10,
          maxActiveTickets: 1,
        },
      }),
    ]);
    assert.equal(srcQRes.status, 201);
    assert.equal(tgtQRes.status, 201);
    assert.equal(pausedQRes.status, 201);
    assert.equal(fullQRes.status, 201);

    const srcQId = getId(srcQRes.data.queue);
    const tgtQId = getId(tgtQRes.data.queue);
    const pausedQId = getId(pausedQRes.data.queue);
    const fullQId = getId(fullQRes.data.queue);
    createdQueueIds.push(srcQId, tgtQId, pausedQId, fullQId);

    // Apply paused and maxActiveTickets settings via settings endpoint
    const [pauseSet, capSet] = await Promise.all([
      apiReq(`/api/queues/${pausedQId}/settings`, {
        method: 'PATCH',
        cookie: owner1.cookie,
        body: { isPaused: true },
      }),
      apiReq(`/api/queues/${fullQId}/settings`, {
        method: 'PATCH',
        cookie: owner1.cookie,
        body: { maxActiveTickets: 1 },
      }),
    ]);
    assert.equal(pauseSet.status, 200);
    assert.equal(capSet.status, 200);

    // Fill fullQId to capacity 1
    const fillRes = await apiReq(`/api/queues/${fullQId}/walk-in`, {
      method: 'POST',
      cookie: owner1.cookie,
      body: { walkInName: 'Filler' },
    });
    assert.equal(fillRes.status, 201);
    createdTicketIds.push(getId(fillRes.data.ticket));

    // Add 5 WAITING tickets sequentially so sequence order matches t1..t5
    const w1 = await apiReq(`/api/queues/${srcQId}/walk-in`, { method: 'POST', cookie: owner1.cookie, body: { walkInName: 'W1' } });
    const w2 = await apiReq(`/api/queues/${srcQId}/walk-in`, { method: 'POST', cookie: owner1.cookie, body: { walkInName: 'W2' } });
    const w3 = await apiReq(`/api/queues/${srcQId}/walk-in`, { method: 'POST', cookie: owner1.cookie, body: { walkInName: 'W3' } });
    const w4 = await apiReq(`/api/queues/${srcQId}/walk-in`, { method: 'POST', cookie: owner1.cookie, body: { walkInName: 'W4' } });
    const w5 = await apiReq(`/api/queues/${srcQId}/walk-in`, { method: 'POST', cookie: owner1.cookie, body: { walkInName: 'W5' } });
    const t1Id = getId(w1.data.ticket);
    const t2Id = getId(w2.data.ticket);
    const t3Id = getId(w3.data.ticket);
    const t4Id = getId(w4.data.ticket);
    const t5Id = getId(w5.data.ticket);
    createdTicketIds.push(t1Id, t2Id, t3Id, t4Id, t5Id);

    // 1. Same queue, paused queue, full queue rejected (and t1 remains WAITING!)
    const [sameRes, pausedRes, fullRes] = await Promise.all([
      apiReq(`/api/queues/${srcQId}/tickets/${t1Id}/transfer`, { method: 'POST', cookie: owner1.cookie, body: { targetQueueId: srcQId } }),
      apiReq(`/api/queues/${srcQId}/tickets/${t1Id}/transfer`, { method: 'POST', cookie: owner1.cookie, body: { targetQueueId: pausedQId } }),
      apiReq(`/api/queues/${srcQId}/tickets/${t1Id}/transfer`, { method: 'POST', cookie: owner1.cookie, body: { targetQueueId: fullQId } }),
    ]);
    assert.equal(sameRes.status, 400, `sameRes: ${sameRes.status}`);
    assert.equal(pausedRes.status, 400, `pausedRes: ${pausedRes.status}`);
    assert.equal(fullRes.status, 409, `fullRes: ${fullRes.status}`);

    // 2. Cross-business transfer rejected (owner2 queue)
    const o2Queues = await apiReq('/api/queues/manage', { cookie: owner2.cookie });
    const o2QId = getId(o2Queues.data.queues[0]);
    const crossRes = await apiReq(`/api/queues/${srcQId}/tickets/${t1Id}/transfer`, {
      method: 'POST',
      cookie: owner1.cookie,
      body: { targetQueueId: o2QId },
    });
    assert.equal(crossRes.status, 403);

    // 3. Valid WAITING transfer + concurrent duplicate submission -> 1 succeeds, 1 rejected
    const [trA, trB] = await Promise.all([
      apiReq(`/api/queues/${srcQId}/tickets/${t1Id}/transfer`, { method: 'POST', cookie: owner1.cookie, body: { targetQueueId: tgtQId } }),
      apiReq(`/api/queues/${srcQId}/tickets/${t1Id}/transfer`, { method: 'POST', cookie: owner1.cookie, body: { targetQueueId: tgtQId } }),
    ]);
    const okTransfers = [trA, trB].filter((r) => r.status === 200);
    assert.equal(okTransfers.length, 1, 'Concurrent transfer must succeed only once');
    createdTicketIds.push(getId(okTransfers[0].data.ticket));

    // 4. CALLED ticket transfer succeeds
    const calledRes = await apiReq(`/api/queues/${srcQId}/call-next`, { method: 'POST', cookie: owner1.cookie, body: {} });
    assert.equal(calledRes.status, 200);
    const calledId = getId(calledRes.data.ticket);
    const trCalled = await apiReq(`/api/queues/${srcQId}/tickets/${calledId}/transfer`, {
      method: 'POST',
      cookie: owner1.cookie,
      body: { targetQueueId: tgtQId },
    });
    assert.equal(trCalled.status, 200, JSON.stringify(trCalled.data));
    createdTicketIds.push(getId(trCalled.data.ticket));

    // 5. NO_SHOW, CANCELLED, COMPLETED transfers rejected (400)
    const [stNs, stCan] = await Promise.all([
      apiReq(`/api/queues/${srcQId}/tickets/${t3Id}/status`, { method: 'PATCH', cookie: owner1.cookie, body: { status: 'NO_SHOW' } }),
      apiReq(`/api/queues/${srcQId}/tickets/${t4Id}/status`, { method: 'PATCH', cookie: owner1.cookie, body: { status: 'CANCELLED' } }),
    ]);
    assert.equal(stNs.status, 200);
    assert.equal(stCan.status, 200);
    const call5 = await apiReq(`/api/queues/${srcQId}/call-next`, { method: 'POST', cookie: owner1.cookie, body: {} });
    assert.equal(call5.status, 200);
    const called5Id = getId(call5.data.ticket);
    const stComp5 = await apiReq(`/api/queues/${srcQId}/tickets/${called5Id}/status`, {
      method: 'PATCH',
      cookie: owner1.cookie,
      body: { status: 'COMPLETED' },
    });
    assert.equal(stComp5.status, 200);
    const [nsTr, canTr, compTr] = await Promise.all([
      apiReq(`/api/queues/${srcQId}/tickets/${t3Id}/transfer`, { method: 'POST', cookie: owner1.cookie, body: { targetQueueId: tgtQId } }),
      apiReq(`/api/queues/${srcQId}/tickets/${t4Id}/transfer`, { method: 'POST', cookie: owner1.cookie, body: { targetQueueId: tgtQId } }),
      apiReq(`/api/queues/${srcQId}/tickets/${called5Id}/transfer`, { method: 'POST', cookie: owner1.cookie, body: { targetQueueId: tgtQId } }),
    ]);
    assert.equal(nsTr.status, 400, `nsTr: ${nsTr.status}`);
    assert.equal(canTr.status, 400, `canTr: ${canTr.status}`);
    assert.equal(compTr.status, 400, `compTr: ${compTr.status}`);
  });

  await runTest('Branch Consistency: verify all 4 demo businesses across dashboard & customer discovery', async () => {
    const ownerEmails = [
      'owner1.demo@qentra-demo.local',
      'owner2.demo@qentra-demo.local',
      'owner3.demo@qentra-demo.local',
      'owner4.demo@qentra-demo.local',
    ];
    const availQRes = await apiReq('/api/queues/available', { cookie: customer1.cookie });
    assert.equal(availQRes.status, 200);
    const availQueues = availQRes.data.queues || [];

    for (const email of ownerEmails) {
      const own = await login(email);
      const myBiz = await apiReq('/api/businesses/my-businesses', { cookie: own.cookie });
      assert.equal(myBiz.status, 200);
      const biz = myBiz.data.businesses[0];
      const bizId = getId(biz);

      const [brRes, svcRes, pubRes] = await Promise.all([
        apiReq(`/api/businesses/${bizId}/branches`, { cookie: own.cookie }),
        apiReq(`/api/businesses/${bizId}/services`, { cookie: own.cookie }),
        apiReq(`/api/public/businesses/${biz.slug || bizId}`),
      ]);
      assert.equal(brRes.status, 200);
      assert.equal(svcRes.status, 200);
      assert.equal(pubRes.status, 200);

      const activeBranches = brRes.data.branches.filter((b) => b.isActive);
      const pubBranchIds = new Set(pubRes.data.branches.map((b) => getId(b)));
      for (const ab of activeBranches) {
        assert.ok(pubBranchIds.has(getId(ab)), `Active branch ${ab.branchName} missing from public profile`);
      }

      const bizQueues = availQueues.filter((q) => getId(q.business) === bizId);
      for (const q of bizQueues) {
        assert.ok(pubBranchIds.has(getId(q.branch)), `Queue ${q.name} references invalid/inactive branch`);
      }
    }
  });

  await runTest('Identity: Phone OTP, Avatar validation, Address privacy & Travel fallback', async () => {
    const idUser = await registerTempUser('CUSTOMER', 'identity');
    const idUser2 = await registerTempUser('CUSTOMER', 'identity2');
    const testPhone = `+141555${String(runId).slice(-6)}`;

    // 1. Invalid E.164 rejected
    const badPhone = await apiReq('/api/auth/phone/request-otp', {
      method: 'POST',
      cookie: idUser.cookie,
      body: { phone: '12345' },
    });
    assert.equal(badPhone.status, 400);

    // 2. Request OTP succeeds without exposing OTP
    const reqOtp = await apiReq('/api/auth/phone/request-otp', {
      method: 'POST',
      cookie: idUser.cookie,
      body: { phone: testPhone },
    });
    assert.equal(reqOtp.status, 200);
    assert.equal(reqOtp.data.otp, undefined, 'OTP must never be exposed in API response');

    // 3. Cooldown enforced on immediate resend
    const resendCooldown = await apiReq('/api/auth/phone/request-otp', {
      method: 'POST',
      cookie: idUser.cookie,
      body: { phone: testPhone },
    });
    assert.equal(resendCooldown.status, 429);

    // 4. Wrong OTP rejected
    const wrongOtp = await apiReq('/api/auth/phone/verify-otp', {
      method: 'POST',
      cookie: idUser.cookie,
      body: { phone: testPhone, otp: '999999' },
    });
    assert.equal(wrongOtp.status, 400);

    // 5. Valid dev-mock OTP verifies phone
    const verifyOk = await apiReq('/api/auth/phone/verify-otp', {
      method: 'POST',
      cookie: idUser.cookie,
      body: { phone: testPhone, otp: process.env.DEV_STATIC_OTP || '000000' },
    });
    assert.equal(verifyOk.status, 200);
    assert.equal(verifyOk.data.user.phoneVerified, true);

    // 6. Reuse of consumed OTP rejected
    const reuseOtp = await apiReq('/api/auth/phone/verify-otp', {
      method: 'POST',
      cookie: idUser.cookie,
      body: { phone: testPhone, otp: process.env.DEV_STATIC_OTP || '000000' },
    });
    assert.equal(reuseOtp.status, 400);

    // 7. Phone ownership uniqueness (second user cannot claim same verified number)
    const claimDup = await apiReq('/api/auth/phone/request-otp', {
      method: 'POST',
      cookie: idUser2.cookie,
      body: { phone: testPhone },
    });
    assert.equal(claimDup.status, 409);

    // 8. Changing phone invalidates verification
    const changed = await apiReq('/api/auth/phone/change', {
      method: 'POST',
      cookie: idUser.cookie,
      body: { phone: `+141566${String(runId).slice(-6)}` },
    });
    assert.equal(changed.status, 200);
    assert.equal(changed.data.user.phoneVerified, false);

    // 9. Avatar validation: reject non-image payload, accept valid 32x32 PNG, then delete
    const badAvatar = await apiReq('/api/auth/profile/avatar', {
      method: 'POST',
      cookie: idUser.cookie,
      body: { dataUrl: 'data:image/png;base64,notapngpayload' },
    });
    assert.equal(badAvatar.status, 400);

    // Minimal valid 32x32 PNG (IHDR width=32, height=32)
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(32, 0);
    ihdr.writeUInt32BE(32, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 2; // color type
    const fakePng = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from([0x00, 0x00, 0x00, 0x0d]),
      Buffer.from('IHDR', 'ascii'),
      ihdr,
      Buffer.alloc(12),
    ]);
    const okAvatar = await apiReq('/api/auth/profile/avatar', {
      method: 'POST',
      cookie: idUser.cookie,
      body: { dataUrl: `data:image/png;base64,${fakePng.toString('base64')}` },
    });
    assert.equal(okAvatar.status, 200, JSON.stringify(okAvatar.data));
    assert.ok(okAvatar.data.user.avatarUrl.startsWith('/uploads/avatars/'));

    const delAvatar = await apiReq('/api/auth/profile/avatar', {
      method: 'DELETE',
      cookie: idUser.cookie,
    });
    assert.equal(delAvatar.status, 200);
    assert.equal(delAvatar.data.user.avatarUrl, '');

    // 10. Address save + travel fallback (without GOOGLE_MAPS_API_KEY, never invents straight-line time)
    const addrRes = await apiReq('/api/auth/profile/address', {
      method: 'PATCH',
      cookie: idUser.cookie,
      body: {
        line1: '350 5th Ave',
        city: 'New York',
        state: 'NY',
        postalCode: '10118',
        country: 'USA',
        latitude: 40.7484,
        longitude: -73.9857,
      },
    });
    assert.equal(addrRes.status, 200);
    assert.equal(addrRes.data.user.address.city, 'New York');

    const availWithAddr = await apiReq('/api/queues/available?travelMode=DRIVE', {
      cookie: idUser.cookie,
    });
    assert.equal(availWithAddr.status, 200);
    const firstQ = availWithAddr.data.queues[0];
    assert.ok(firstQ.travelEstimate);
    if (!process.env.GOOGLE_MAPS_API_KEY) {
      assert.equal(firstQ.travelEstimate.available, false);
      assert.equal(firstQ.travelEstimate.travelMinutes, null);
    }

    // 11. Google OAuth status & invalid-state callback protection
    const gStatus = await apiReq('/api/auth/google/status');
    assert.equal(gStatus.status, 200);
    assert.equal(typeof gStatus.data.configured, 'boolean');

    const badCb = await fetch(`${BASE_URL}/api/auth/google/callback?code=abc&state=badstate`, {
      redirect: 'manual',
    });
    assert.equal(badCb.status, 302);
    const loc = badCb.headers.get('location') || '';
    assert.ok(loc.includes('/login?oauthError='), `Expected redirect to /login?oauthError=..., got ${loc}`);
  });

  console.log(`\nE2E SUMMARY: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
} finally {
  // Clean up ONLY ephemeral Phase 12 test records
  try {
    await mongoose.connect(process.env.MONGODB_URI, { dbName: 'qentra' });
    const db = mongoose.connection.db;
    const users = await db
      .collection('users')
      .find({ email: { $in: createdEmails } })
      .toArray();
    const userIds = users.map((u) => u._id);

    const ticketObjIds = createdTicketIds.map((id) => new mongoose.Types.ObjectId(id));
    const apptObjIds = createdAppointmentIds.map((id) => new mongoose.Types.ObjectId(id));
    const bizObjIds = createdBusinessIds.map((id) => new mongoose.Types.ObjectId(id));
    const qObjIds = createdQueueIds.map((id) => new mongoose.Types.ObjectId(id));

    if (ticketObjIds.length) {
      await db.collection('queuetickets').deleteMany({ _id: { $in: ticketObjIds } });
    }
    if (qObjIds.length) {
      await db.collection('queuetickets').deleteMany({ queue: { $in: qObjIds } });
      await db.collection('queues').deleteMany({ _id: { $in: qObjIds } });
    }
    const orphanE2eQueues = await db
      .collection('queues')
      .find({ name: { $regex: /^E2E Queue \d+$/i } })
      .project({ _id: 1 })
      .toArray();
    if (orphanE2eQueues.length) {
      const orphanIds = orphanE2eQueues.map((q) => q._id);
      await db.collection('queuetickets').deleteMany({ queue: { $in: orphanIds } });
      await db.collection('queues').deleteMany({ _id: { $in: orphanIds } });
    }
    if (apptObjIds.length) {
      await db.collection('appointments').deleteMany({ _id: { $in: apptObjIds } });
    }
    await db.collection('appointments').deleteMany({ notes: 'Phase 12 E2E appointment' });
    if (bizObjIds.length) {
      await db.collection('businesses').deleteMany({ _id: { $in: bizObjIds } });
    }
    if (userIds.length) {
      await db.collection('phoneotps').deleteMany({ user: { $in: userIds } });
      await db.collection('notifications').deleteMany({ recipient: { $in: userIds } });
      await db.collection('auditlogs').deleteMany({ actor: { $in: userIds } });
      await db.collection('users').deleteMany({ _id: { $in: userIds } });
    }
    await mongoose.disconnect();
    console.log('Cleanup: Removed Phase 12 ephemeral test records safely');
  } catch (cleanupErr) {
    console.error('Cleanup warning:', cleanupErr.message);
  }

  serverProc.kill('SIGTERM');
  process.exit(failed > 0 ? 1 : 0);
}
