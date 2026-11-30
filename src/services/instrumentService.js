import { AppError } from '../utils/errors.js';
import { SAFETY_TIERS } from '../db/database.js';

const VALID_STATUSES = new Set(['operational', 'maintenance', 'offline']);
const VALID_CATEGORIES = new Set([
  'Electronics',
  'Fabrication',
  'Computing',
  'Chemistry & Bio',
  'Optics',
]);

export function todayIsoDate() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function listInstruments(db, filters = {}) {
  const search = String(filters.search ?? '').trim().toLowerCase();
  const category = String(filters.category ?? '').trim();
  const status = String(filters.status ?? '').trim();
  const today = todayIsoDate();

  const clauses = [];
  const params = [];

  if (category && category !== 'all') {
    clauses.push('i.category = ?');
    params.push(category);
  }
  if (status && status !== 'all') {
    clauses.push('i.status = ?');
    params.push(status);
  }
  if (search) {
    clauses.push(
      '(LOWER(i.name) LIKE ? OR LOWER(i.code) LIKE ? OR LOWER(i.lab_room) LIKE ? OR LOWER(i.specs) LIKE ?)'
    );
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern, pattern);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT
         i.id,
         i.code,
         i.name,
         i.category,
         i.lab_room AS labRoom,
         i.description,
         i.specs,
         i.status,
         i.required_tier AS requiredTier,
         i.max_slot_minutes AS maxSlotMinutes,
         i.created_at AS createdAt,
         i.updated_at AS updatedAt,
         (SELECT COUNT(*) FROM fault_reports f
          WHERE f.instrument_id = i.id AND f.status != 'resolved') AS openFaultCount,
         (SELECT COUNT(*) FROM bookings b
          WHERE b.instrument_id = i.id AND b.booking_date = ? AND b.status IN ('confirmed', 'checked_in')) AS todayBookingCount
       FROM instruments i
       ${whereSql}
       ORDER BY
         CASE i.status WHEN 'operational' THEN 0 WHEN 'maintenance' THEN 1 ELSE 2 END,
         i.code ASC`
    )
    .all(today, ...params);

  return rows.map((r) => ({
    ...r,
    requiredTierLabel: r.requiredTier ? SAFETY_TIERS[r.requiredTier] ?? r.requiredTier : 'Open Access (No Tier Required)',
  }));
}

export function getInstrumentDetail(db, id, dateParam) {
  const instrumentId = Number(id);
  if (!Number.isInteger(instrumentId) || instrumentId <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid instrument ID.');
  }

  const instrument = db
    .prepare(
      `SELECT id, code, name, category, lab_room AS labRoom, description, specs,
              status, required_tier AS requiredTier, max_slot_minutes AS maxSlotMinutes,
              created_at AS createdAt, updated_at AS updatedAt
       FROM instruments WHERE id = ?`
    )
    .get(instrumentId);

  if (!instrument) {
    throw new AppError(404, 'NOT_FOUND', 'Instrument not found.');
  }

  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(dateParam ?? '')
    ? dateParam
    : todayIsoDate();

  const bookings = db
    .prepare(
      `SELECT b.id, b.booking_date AS bookingDate, b.start_time AS startTime,
              b.end_time AS endTime, b.status, b.purpose,
              u.name AS bookedByName, u.university_id AS bookedByUniversityId
       FROM bookings b
       JOIN users u ON u.id = b.user_id
       WHERE b.instrument_id = ? AND b.booking_date = ? AND b.status IN ('confirmed', 'checked_in', 'completed')
       ORDER BY b.start_time ASC`
    )
    .all(instrumentId, targetDate);

  const faults = db
    .prepare(
      `SELECT f.id, f.title, f.description, f.severity, f.status,
              f.resolution_notes AS resolutionNotes, f.created_at AS createdAt,
              u.name AS reportedByName
       FROM fault_reports f
       JOIN users u ON u.id = f.reported_by
       WHERE f.instrument_id = ?
       ORDER BY f.created_at DESC
       LIMIT 10`
    )
    .all(instrumentId);

  return {
    instrument: {
      ...instrument,
      requiredTierLabel: instrument.requiredTier
        ? SAFETY_TIERS[instrument.requiredTier] ?? instrument.requiredTier
        : 'Open Access (No Tier Required)',
    },
    date: targetDate,
    bookings,
    faults,
  };
}

export function createInstrument(db, user, payload) {
  if (user.role !== 'technician') {
    throw new AppError(403, 'FORBIDDEN', 'Only lab technicians can add instruments.');
  }

  const code = String(payload.code ?? '').trim().toUpperCase();
  const name = String(payload.name ?? '').trim();
  const category = String(payload.category ?? '').trim();
  const labRoom = String(payload.labRoom ?? '').trim();
  const description = String(payload.description ?? '').trim();
  const specs = String(payload.specs ?? '').trim();
  const status = String(payload.status ?? 'operational').trim();
  const requiredTier = payload.requiredTier ? String(payload.requiredTier).trim() : null;
  const maxSlotMinutes = Number(payload.maxSlotMinutes ?? 180);

  if (code.length < 3 || code.length > 24) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Instrument code must be 3–24 characters.');
  }
  if (name.length < 3 || name.length > 120) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Instrument name must be 3–120 characters.');
  }
  if (!VALID_CATEGORIES.has(category)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid instrument category.');
  }
  if (labRoom.length < 2 || labRoom.length > 80) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Lab room must be 2–80 characters.');
  }
  if (description.length < 10) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Description must be at least 10 characters.');
  }
  if (!VALID_STATUSES.has(status)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid instrument status.');
  }
  if (requiredTier && !Object.hasOwn(SAFETY_TIERS, requiredTier)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid safety tier.');
  }
  if (!Number.isInteger(maxSlotMinutes) || maxSlotMinutes < 30 || maxSlotMinutes > 480) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Max slot minutes must be between 30 and 480.');
  }

  const dup = db.prepare('SELECT id FROM instruments WHERE code = ?').get(code);
  if (dup) {
    throw new AppError(409, 'DUPLICATE_CODE', `Instrument code ${code} already exists.`);
  }

  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO instruments (
         code, name, category, lab_room, description, specs, status,
         required_tier, max_slot_minutes, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      code,
      name,
      category,
      labRoom,
      description,
      specs || 'Standard lab configuration',
      status,
      requiredTier,
      maxSlotMinutes,
      now,
      now
    );

  return getInstrumentDetail(db, res.lastInsertRowid).instrument;
}

export function updateInstrument(db, user, id, payload) {
  if (user.role !== 'technician') {
    throw new AppError(403, 'FORBIDDEN', 'Only lab technicians can update instruments.');
  }

  const instrumentId = Number(id);
  const existing = db.prepare('SELECT * FROM instruments WHERE id = ?').get(instrumentId);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Instrument not found.');
  }

  const nextStatus = payload.status !== undefined ? String(payload.status).trim() : existing.status;
  if (!VALID_STATUSES.has(nextStatus)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid instrument status.');
  }

  const nextName = payload.name !== undefined ? String(payload.name).trim() : existing.name;
  const nextLabRoom = payload.labRoom !== undefined ? String(payload.labRoom).trim() : existing.lab_room;
  const nextDescription =
    payload.description !== undefined ? String(payload.description).trim() : existing.description;
  const nextSpecs = payload.specs !== undefined ? String(payload.specs).trim() : existing.specs;
  const nextTier =
    payload.requiredTier !== undefined
      ? payload.requiredTier
        ? String(payload.requiredTier).trim()
        : null
      : existing.required_tier;

  if (nextName.length < 3) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Instrument name must be at least 3 characters.');
  }
  if (nextTier && !Object.hasOwn(SAFETY_TIERS, nextTier)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid safety tier.');
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE instruments
     SET name = ?, lab_room = ?, description = ?, specs = ?, status = ?,
         required_tier = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextName, nextLabRoom, nextDescription, nextSpecs, nextStatus, nextTier, now, instrumentId);

  // Flag upcoming bookings if instrument moves out of operational status
  if (nextStatus !== 'operational' && existing.status === 'operational') {
    const today = todayIsoDate();
    db.prepare(
      `UPDATE bookings
       SET flag_note = ?, updated_at = ?
       WHERE instrument_id = ? AND booking_date >= ? AND status = 'confirmed'`
    ).run(
      `Instrument placed in ${nextStatus} — confirm rescheduling with lab technician.`,
      now,
      instrumentId,
      today
    );
  } else if (nextStatus === 'operational' && existing.status !== 'operational') {
    const today = todayIsoDate();
    db.prepare(
      `UPDATE bookings
       SET flag_note = '', updated_at = ?
       WHERE instrument_id = ? AND booking_date >= ? AND status = 'confirmed'`
    ).run(now, instrumentId, today);
  }

  return getInstrumentDetail(db, instrumentId).instrument;
}
