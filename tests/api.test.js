import test from 'node:test';
import assert from 'node:assert/strict';
import { createPulseLabApp } from '../src/app.js';

function futureDate(daysAhead = 2) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function startTestServer() {
  const app = createPulseLabApp({
    dbPath: ':memory:',
    port: 0,
    host: '127.0.0.1',
    nodeEnv: 'test',
    sessionSecret: 'test-session-secret-0123456789abcdef',
  });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const addr = app.server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { app, baseUrl };
}

async function apiFetch(baseUrl, path, { method = 'GET', body, cookie } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  const sessionCookie = setCookie ? setCookie.split(';')[0] : cookie;
  const json = await res.json();
  return { status: res.status, json, cookie: sessionCookie };
}

test('health endpoint and seeded catalog are available', async () => {
  const { app, baseUrl } = await startTestServer();
  try {
    const health = await apiFetch(baseUrl, '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.status, 'ok');
    assert.equal(health.json.instrumentsCount, 8);

    const list = await apiFetch(baseUrl, '/api/instruments?category=Electronics');
    assert.equal(list.status, 200);
    assert.equal(list.json.instruments.length, 2);
  } finally {
    await app.close();
  }
});

test('authentication, safety tier gate, conflict prevention, and booking lifecycle', async () => {
  const { app, baseUrl } = await startTestServer();
  try {
    // 1. Unauthenticated booking fails with 401
    const unauth = await apiFetch(baseUrl, '/api/bookings', {
      method: 'POST',
      body: {
        instrumentId: 1,
        bookingDate: futureDate(3),
        startTime: '09:00',
        endTime: '10:00',
        purpose: 'Unauthorized attempt',
      },
    });
    assert.equal(unauth.status, 401);

    // 2. Register a new student (no tier-2 certification initially)
    const reg = await apiFetch(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Kiran Rao',
        email: 'kiran.rao@demo.pulselab.edu',
        universityId: 'STU-2026-888',
        department: 'Physics',
        password: 'TestPassword!99',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.user.role, 'student');
    const kiranCookie = reg.cookie;

    // 3. Student cannot book tier-2 electronics instrument (ECE-OSC-01, id 1)
    const blocked = await apiFetch(baseUrl, '/api/bookings', {
      method: 'POST',
      cookie: kiranCookie,
      body: {
        instrumentId: 1,
        bookingDate: futureDate(3),
        startTime: '09:00',
        endTime: '10:30',
        purpose: 'Measure PWM waveform',
      },
    });
    assert.equal(blocked.status, 403);
    assert.equal(blocked.json.error.code, 'CERTIFICATION_REQUIRED');

    // 4. Student CAN book open-access Optical Inspection Microscope (OPT-MIC-01)
    const instRes = await apiFetch(baseUrl, '/api/instruments?search=OPT-MIC-01');
    const optId = instRes.json.instruments[0].id;
    const slotDate = futureDate(3);

    const okBook = await apiFetch(baseUrl, '/api/bookings', {
      method: 'POST',
      cookie: kiranCookie,
      body: {
        instrumentId: optId,
        bookingDate: slotDate,
        startTime: '10:00',
        endTime: '11:30',
        purpose: 'Inspect PCB solder joints',
      },
    });
    assert.equal(okBook.status, 201);
    const bookingId = okBook.json.booking.id;

    // 5. Overlapping booking by another user (Priya) is rejected with 409 SLOT_CONFLICT
    const priyaLogin = await apiFetch(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: {
        email: 'priya.nair@demo.pulselab.edu',
        password: 'DemoStudent!2026',
      },
    });
    assert.equal(priyaLogin.status, 200);

    const conflict = await apiFetch(baseUrl, '/api/bookings', {
      method: 'POST',
      cookie: priyaLogin.cookie,
      body: {
        instrumentId: optId,
        bookingDate: slotDate,
        startTime: '11:00',
        endTime: '12:00',
        purpose: 'Overlapping inspection slot',
      },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.json.error.code, 'SLOT_CONFLICT');

    // 6. Check-in -> complete lifecycle
    const checkedIn = await apiFetch(baseUrl, `/api/bookings/${bookingId}/status`, {
      method: 'PATCH',
      cookie: kiranCookie,
      body: { status: 'checked_in' },
    });
    assert.equal(checkedIn.status, 200);
    assert.equal(checkedIn.json.booking.status, 'checked_in');

    const completed = await apiFetch(baseUrl, `/api/bookings/${bookingId}/status`, {
      method: 'PATCH',
      cookie: kiranCookie,
      body: { status: 'completed' },
    });
    assert.equal(completed.status, 200);
    assert.equal(completed.json.booking.status, 'completed');

    // 7. Technician grants tier-2-electronics to Kiran, who can now book ECE-OSC-01
    const techLogin = await apiFetch(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: {
        email: 'vikram.sen@demo.pulselab.edu',
        password: 'DemoTech!2026',
      },
    });
    assert.equal(techLogin.status, 200);

    const grant = await apiFetch(baseUrl, '/api/certifications', {
      method: 'POST',
      cookie: techLogin.cookie,
      body: {
        userId: reg.json.user.id,
        tierCode: 'tier-2-electronics',
        status: 'active',
        notes: 'Passed bench orientation',
      },
    });
    assert.equal(grant.status, 200);

    const nowAllowed = await apiFetch(baseUrl, '/api/bookings', {
      method: 'POST',
      cookie: kiranCookie,
      body: {
        instrumentId: 1,
        bookingDate: futureDate(4),
        startTime: '14:00',
        endTime: '15:30',
        purpose: 'Check amplifier frequency response',
      },
    });
    assert.equal(nowAllowed.status, 201);
  } finally {
    await app.close();
  }
});

test('fault reporting, technician triage flagging bookings, and RBAC enforcement', async () => {
  const { app, baseUrl } = await startTestServer();
  try {
    const priya = await apiFetch(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'priya.nair@demo.pulselab.edu', password: 'DemoStudent!2026' },
    });
    const tech = await apiFetch(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'vikram.sen@demo.pulselab.edu', password: 'DemoTech!2026' },
    });

    // Student cannot create instrument or triage fault
    const forbidInst = await apiFetch(baseUrl, '/api/instruments', {
      method: 'POST',
      cookie: priya.cookie,
      body: {
        code: 'ECE-NEW-99',
        name: 'Unauthorized Instrument',
        category: 'Electronics',
        labRoom: 'B-200',
        description: 'Should be forbidden for student accounts',
      },
    });
    assert.equal(forbidInst.status, 403);

    // Priya books ECE-OSC-01 (id 1) for 5 days ahead
    const futureBook = await apiFetch(baseUrl, '/api/bookings', {
      method: 'POST',
      cookie: priya.cookie,
      body: {
        instrumentId: 1,
        bookingDate: futureDate(5),
        startTime: '09:00',
        endTime: '10:00',
        purpose: 'Measure motor driver noise',
      },
    });
    assert.equal(futureBook.status, 201);

    // Priya reports a fault on ECE-OSC-01
    const fault = await apiFetch(baseUrl, '/api/faults', {
      method: 'POST',
      cookie: priya.cookie,
      body: {
        instrumentId: 1,
        severity: 'high',
        title: 'Channel 1 BNC shield intermittent',
        description: 'Trace drops out whenever probe cable is flexed near BNC collar.',
      },
    });
    assert.equal(fault.status, 201);

    // Technician triages fault and sets instrument to maintenance
    const triage = await apiFetch(baseUrl, `/api/faults/${fault.json.fault.id}`, {
      method: 'PATCH',
      cookie: tech.cookie,
      body: {
        status: 'in_progress',
        instrumentStatus: 'maintenance',
        resolutionNotes: 'Replacing BNC input jack assembly',
      },
    });
    assert.equal(triage.status, 200);
    assert.equal(triage.json.fault.instrumentStatus, 'maintenance');

    // Priya's upcoming booking on ECE-OSC-01 is automatically flagged
    const myBookings = await apiFetch(baseUrl, '/api/bookings', { cookie: priya.cookie });
    const updated = myBookings.json.bookings.find((b) => b.id === futureBook.json.booking.id);
    assert.match(updated.flagNote, /maintenance/i);

    // Booking on maintenance instrument is blocked
    const blockedMaint = await apiFetch(baseUrl, '/api/bookings', {
      method: 'POST',
      cookie: priya.cookie,
      body: {
        instrumentId: 1,
        bookingDate: futureDate(6),
        startTime: '11:00',
        endTime: '12:00',
        purpose: 'Should fail while in maintenance',
      },
    });
    assert.equal(blockedMaint.status, 409);
    assert.equal(blockedMaint.json.error.code, 'INSTRUMENT_UNAVAILABLE');
  } finally {
    await app.close();
  }
});
