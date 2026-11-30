import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';
import { createBooking, cancelBooking } from '../src/services/bookingService.js';
import { listInstruments, updateInstrument } from '../src/services/instrumentService.js';
import { loginUser } from '../src/services/authService.js';
import { getConfig } from '../src/config.js';

function futureDate(daysAhead = 3) {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

test('booking service enforces hours, duration cap, and cancellation', () => {
  const db = openDatabase(':memory:');
  seedDatabase(db);
  const cfg = getConfig({ dbPath: ':memory:', nodeEnv: 'test', sessionSecret: 'unit-test-secret-0123456789abcdef' });
  const { user: priya } = loginUser(
    db,
    { email: 'priya.nair@demo.pulselab.edu', password: 'DemoStudent!2026' },
    cfg
  );

  // Outside hours rejected
  assert.throws(
    () =>
      createBooking(db, priya, {
        instrumentId: 1,
        bookingDate: futureDate(2),
        startTime: '07:00',
        endTime: '08:00',
        purpose: 'Too early for lab hours',
      }),
    (err) => err.code === 'OUTSIDE_HOURS'
  );

  // Exceeding instrument max_slot_minutes (180 for ECE-OSC-01) rejected
  assert.throws(
    () =>
      createBooking(db, priya, {
        instrumentId: 1,
        bookingDate: futureDate(2),
        startTime: '09:00',
        endTime: '13:00',
        purpose: 'Four hours exceeds 180 min limit',
      }),
    (err) => err.code === 'DURATION_EXCEEDED'
  );

  // Valid booking and cancel
  const booking = createBooking(db, priya, {
    instrumentId: 1,
    bookingDate: futureDate(2),
    startTime: '09:00',
    endTime: '10:30',
    purpose: 'Measure power rail ripple',
  });
  assert.equal(booking.status, 'confirmed');

  const cancelled = cancelBooking(db, priya, booking.id, { reason: 'Bench moved' });
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.cancelReason, 'Bench moved');
  db.close();
});

test('instrument filter and maintenance flag clearing work symmetrically', () => {
  const db = openDatabase(':memory:');
  seedDatabase(db);
  const cfg = getConfig({ dbPath: ':memory:', nodeEnv: 'test', sessionSecret: 'unit-test-secret-0123456789abcdef' });
  const { user: tech } = loginUser(
    db,
    { email: 'vikram.sen@demo.pulselab.edu', password: 'DemoTech!2026' },
    cfg
  );

  const maint = listInstruments(db, { status: 'maintenance' });
  assert.equal(maint.length, 1);
  assert.equal(maint[0].code, 'FAB-SLA-03');

  // Restoring FAB-SLA-03 to operational clears maintenance flag on upcoming bookings
  const restored = updateInstrument(db, tech, maint[0].id, { status: 'operational' });
  assert.equal(restored.status, 'operational');
  const flaggedCount = db
    .prepare("SELECT COUNT(*) AS c FROM bookings WHERE instrument_id = ? AND flag_note != ''")
    .get(maint[0].id).c;
  assert.equal(flaggedCount, 0);
  db.close();
});
