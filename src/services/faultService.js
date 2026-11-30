import { AppError } from '../utils/errors.js';
import { todayIsoDate } from './instrumentService.js';

const VALID_SEVERITIES = new Set(['low', 'medium', 'high', 'critical']);
const VALID_FAULT_STATUSES = new Set(['open', 'in_progress', 'resolved']);
const VALID_INST_STATUSES = new Set(['operational', 'maintenance', 'offline']);

export function listFaultReports(db, filters = {}) {
  const status = String(filters.status ?? '').trim();
  const severity = String(filters.severity ?? '').trim();
  const clauses = [];
  const params = [];

  if (status && status !== 'all') {
    clauses.push('f.status = ?');
    params.push(status);
  }
  if (severity && severity !== 'all') {
    clauses.push('f.severity = ?');
    params.push(severity);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db
    .prepare(
      `SELECT f.id, f.instrument_id AS instrumentId, f.reported_by AS reportedBy,
              f.title, f.description, f.severity, f.status,
              f.resolution_notes AS resolutionNotes, f.assigned_to AS assignedTo,
              f.created_at AS createdAt, f.updated_at AS updatedAt,
              i.code AS instrumentCode, i.name AS instrumentName, i.status AS instrumentStatus,
              u.name AS reporterName, u.university_id AS reporterUniversityId,
              t.name AS assigneeName
       FROM fault_reports f
       JOIN instruments i ON i.id = f.instrument_id
       JOIN users u ON u.id = f.reported_by
       LEFT JOIN users t ON t.id = f.assigned_to
       ${whereSql}
       ORDER BY
         CASE f.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,
         CASE f.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
         f.created_at DESC`
    )
    .all(...params);
}

export function createFaultReport(db, user, payload) {
  const instrumentId = Number(payload.instrumentId);
  const title = String(payload.title ?? '').trim();
  const description = String(payload.description ?? '').trim();
  const severity = String(payload.severity ?? 'medium').trim().toLowerCase();

  if (!Number.isInteger(instrumentId) || instrumentId <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please choose an instrument.');
  }
  if (title.length < 5 || title.length > 120) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Fault summary must be 5–120 characters.');
  }
  if (description.length < 10 || description.length > 1000) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Fault details must be 10–1000 characters.');
  }
  if (!VALID_SEVERITIES.has(severity)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Severity must be low, medium, high, or critical.');
  }

  const inst = db.prepare('SELECT id FROM instruments WHERE id = ?').get(instrumentId);
  if (!inst) {
    throw new AppError(404, 'NOT_FOUND', 'Instrument not found.');
  }

  const now = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO fault_reports (
         instrument_id, reported_by, title, description, severity, status,
         resolution_notes, assigned_to, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, 'open', '', NULL, ?, ?)`
    )
    .run(instrumentId, user.id, title, description, severity, now, now);

  return listFaultReports(db).find((f) => f.id === Number(res.lastInsertRowid));
}

export function updateFaultReport(db, user, faultId, payload) {
  if (user.role !== 'technician') {
    throw new AppError(403, 'FORBIDDEN', 'Only lab technicians can triage fault reports.');
  }

  const id = Number(faultId);
  const existing = db.prepare('SELECT * FROM fault_reports WHERE id = ?').get(id);
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Fault report not found.');
  }

  const nextStatus = payload.status !== undefined ? String(payload.status).trim() : existing.status;
  const nextNotes =
    payload.resolutionNotes !== undefined
      ? String(payload.resolutionNotes).trim().slice(0, 500)
      : existing.resolution_notes;
  const instrumentStatus =
    payload.instrumentStatus !== undefined ? String(payload.instrumentStatus).trim() : null;

  if (!VALID_FAULT_STATUSES.has(nextStatus)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid fault ticket status.');
  }
  if (instrumentStatus && !VALID_INST_STATUSES.has(instrumentStatus)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid instrument status.');
  }

  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(
      `UPDATE fault_reports
       SET status = ?, resolution_notes = ?, assigned_to = ?, updated_at = ?
       WHERE id = ?`
    ).run(nextStatus, nextNotes, user.id, now, id);

    if (instrumentStatus) {
      db.prepare('UPDATE instruments SET status = ?, updated_at = ? WHERE id = ?').run(
        instrumentStatus,
        now,
        existing.instrument_id
      );

      if (instrumentStatus !== 'operational') {
        db.prepare(
          `UPDATE bookings
           SET flag_note = ?, updated_at = ?
           WHERE instrument_id = ? AND booking_date >= ? AND status = 'confirmed'`
        ).run(
          `Instrument placed in ${instrumentStatus} due to fault #${id} — confirm rescheduling.`,
          now,
          existing.instrument_id,
          todayIsoDate()
        );
      } else {
        db.prepare(
          `UPDATE bookings
           SET flag_note = '', updated_at = ?
           WHERE instrument_id = ? AND booking_date >= ? AND status = 'confirmed'`
        ).run(now, existing.instrument_id, todayIsoDate());
      }
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return listFaultReports(db).find((f) => f.id === id);
}
