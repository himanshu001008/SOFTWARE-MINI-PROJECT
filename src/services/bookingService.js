import { AppError } from '../utils/errors.js';
import { SAFETY_TIERS } from '../db/database.js';
import { todayIsoDate } from './instrumentService.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):(00|30)$/;

export function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function createBooking(db, user, payload) {
  const instrumentId = Number(payload.instrumentId);
  const bookingDate = String(payload.bookingDate ?? '').trim();
  const startTime = String(payload.startTime ?? '').trim();
  const endTime = String(payload.endTime ?? '').trim();
  const purpose = String(payload.purpose ?? '').trim();

  if (!Number.isInteger(instrumentId) || instrumentId <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please select a valid instrument.');
  }
  if (!DATE_RE.test(bookingDate)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Booking date must be in YYYY-MM-DD format.');
  }
  if (bookingDate < todayIsoDate()) {
    throw new AppError(400, 'PAST_DATE', 'Cannot book a slot in the past.');
  }
  if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Start and end times must be in 30-minute increments (HH:00 or HH:30).'
    );
  }

  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (startMin < 8 * 60 || endMin > 20 * 60) {
    throw new AppError(
      400,
      'OUTSIDE_HOURS',
      'Lab booking hours are 08:00 to 20:00.'
    );
  }
  if (endMin <= startMin) {
    throw new AppError(400, 'INVALID_RANGE', 'End time must be after start time.');
  }
  if (purpose.length < 5 || purpose.length > 240) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Experiment or usage purpose must be 5–240 characters.'
    );
  }

  const instrument = db
    .prepare('SELECT * FROM instruments WHERE id = ?')
    .get(instrumentId);
  if (!instrument) {
    throw new AppError(404, 'NOT_FOUND', 'Instrument not found.');
  }
  if (instrument.status !== 'operational') {
    throw new AppError(
      409,
      'INSTRUMENT_UNAVAILABLE',
      `Instrument is currently ${instrument.status} and cannot be booked.`
    );
  }

  const duration = endMin - startMin;
  if (duration > instrument.max_slot_minutes) {
    throw new AppError(
      400,
      'DURATION_EXCEEDED',
      `Maximum booking duration for ${instrument.code} is ${instrument.max_slot_minutes} minutes.`
    );
  }

  // Enforce safety certification gate for students
  if (instrument.required_tier && user.role !== 'technician') {
    const activeCert = db
      .prepare(
        `SELECT id FROM certifications
         WHERE user_id = ? AND tier_code = ? AND status = 'active'`
      )
      .get(user.id, instrument.required_tier);

    if (!activeCert) {
      const tierLabel =
        SAFETY_TIERS[instrument.required_tier] ?? instrument.required_tier;
      throw new AppError(
        403,
        'CERTIFICATION_REQUIRED',
        `Safety certification required: ${tierLabel}. Request verification from a lab technician.`
      );
    }
  }

  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE;');
  try {
    const conflict = db
      .prepare(
        `SELECT id, start_time AS startTime, end_time AS endTime
         FROM bookings
         WHERE instrument_id = ?
           AND booking_date = ?
           AND status IN ('confirmed', 'checked_in')
           AND start_time < ?
           AND end_time > ?
         LIMIT 1`
      )
      .get(instrumentId, bookingDate, endTime, startTime);

    if (conflict) {
      throw new AppError(
        409,
        'SLOT_CONFLICT',
        `Time slot conflicts with an existing reservation (${conflict.startTime}–${conflict.endTime}).`
      );
    }

    const res = db
      .prepare(
        `INSERT INTO bookings (
           instrument_id, user_id, booking_date, start_time, end_time,
           purpose, status, flag_note, cancel_reason, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'confirmed', '', '', ?, ?)`
      )
      .run(instrumentId, user.id, bookingDate, startTime, endTime, purpose, now, now);

    db.exec('COMMIT;');
    return getBookingById(db, res.lastInsertRowid);
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

export function getBookingById(db, id) {
  return db
    .prepare(
      `SELECT b.id, b.instrument_id AS instrumentId, b.user_id AS userId,
              b.booking_date AS bookingDate, b.start_time AS startTime,
              b.end_time AS endTime, b.purpose, b.status,
              b.flag_note AS flagNote, b.cancel_reason AS cancelReason,
              b.created_at AS createdAt, b.updated_at AS updatedAt,
              i.code AS instrumentCode, i.name AS instrumentName, i.lab_room AS labRoom,
              u.name AS userName, u.university_id AS universityId
       FROM bookings b
       JOIN instruments i ON i.id = b.instrument_id
       JOIN users u ON u.id = b.user_id
       WHERE b.id = ?`
    )
    .get(id);
}

export function listBookings(db, user, filters = {}) {
  const scopeAll = filters.scope === 'all' && user.role === 'technician';
  const statusFilter = String(filters.status ?? '').trim();

  const clauses = [];
  const params = [];

  if (!scopeAll) {
    clauses.push('b.user_id = ?');
    params.push(user.id);
  }
  if (statusFilter && statusFilter !== 'all') {
    clauses.push('b.status = ?');
    params.push(statusFilter);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db
    .prepare(
      `SELECT b.id, b.instrument_id AS instrumentId, b.user_id AS userId,
              b.booking_date AS bookingDate, b.start_time AS startTime,
              b.end_time AS endTime, b.purpose, b.status,
              b.flag_note AS flagNote, b.cancel_reason AS cancelReason,
              b.created_at AS createdAt, b.updated_at AS updatedAt,
              i.code AS instrumentCode, i.name AS instrumentName, i.lab_room AS labRoom,
              u.name AS userName, u.university_id AS universityId
       FROM bookings b
       JOIN instruments i ON i.id = b.instrument_id
       JOIN users u ON u.id = b.user_id
       ${whereSql}
       ORDER BY b.booking_date DESC, b.start_time DESC`
    )
    .all(...params);
}

export function cancelBooking(db, user, bookingId, payload = {}) {
  const id = Number(bookingId);
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  if (!booking) {
    throw new AppError(404, 'NOT_FOUND', 'Booking not found.');
  }
  if (booking.user_id !== user.id && user.role !== 'technician') {
    throw new AppError(403, 'FORBIDDEN', 'You can only cancel your own bookings.');
  }
  if (booking.status === 'cancelled' || booking.status === 'completed') {
    throw new AppError(
      409,
      'INVALID_STATE',
      `Booking is already ${booking.status}.`
    );
  }

  const reason = String(payload.reason ?? 'Cancelled by user').trim().slice(0, 200);
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE bookings
     SET status = 'cancelled', cancel_reason = ?, updated_at = ?
     WHERE id = ?`
  ).run(reason || 'Cancelled by user', now, id);

  return getBookingById(db, id);
}

export function transitionBookingStatus(db, user, bookingId, nextStatus) {
  const id = Number(bookingId);
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  if (!booking) {
    throw new AppError(404, 'NOT_FOUND', 'Booking not found.');
  }
  if (booking.user_id !== user.id && user.role !== 'technician') {
    throw new AppError(403, 'FORBIDDEN', 'Permission denied for this booking.');
  }

  const allowedTransitions = {
    confirmed: ['checked_in', 'completed'],
    checked_in: ['completed'],
  };
  if (!allowedTransitions[booking.status]?.includes(nextStatus)) {
    throw new AppError(
      409,
      'INVALID_TRANSITION',
      `Cannot move booking from ${booking.status} to ${nextStatus}.`
    );
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE bookings SET status = ?, updated_at = ? WHERE id = ?').run(
    nextStatus,
    now,
    id
  );
  return getBookingById(db, id);
}
