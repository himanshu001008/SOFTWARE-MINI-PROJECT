import { AppError } from '../utils/errors.js';
import {
  createSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../utils/security.js';
import { SAFETY_TIERS } from '../db/database.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeUser(row, certifications = []) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    universityId: row.university_id,
    role: row.role,
    department: row.department,
    createdAt: row.created_at,
    certifications,
  };
}

export function getUserCertifications(db, userId) {
  return db
    .prepare(
      `SELECT id, tier_code AS tierCode, status, granted_at AS grantedAt, notes
       FROM certifications
       WHERE user_id = ?
       ORDER BY tier_code ASC`
    )
    .all(userId);
}

export function registerStudent(db, payload, config) {
  const name = String(payload.name ?? '').trim();
  const email = String(payload.email ?? '').trim().toLowerCase();
  const universityId = String(payload.universityId ?? '').trim().toUpperCase();
  const department = String(payload.department ?? '').trim();
  const password = String(payload.password ?? '');

  if (name.length < 2 || name.length > 80) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Full name must be between 2 and 80 characters.');
  }
  if (!EMAIL_RE.test(email)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please enter a valid academic email address.');
  }
  if (universityId.length < 4 || universityId.length > 32) {
    throw new AppError(400, 'VALIDATION_ERROR', 'University ID must be 4–32 characters.');
  }
  if (department.length < 2 || department.length > 80) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Department must be between 2 and 80 characters.');
  }
  if (password.length < 8) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters long.');
  }

  const dup = db
    .prepare('SELECT id FROM users WHERE email = ? OR university_id = ?')
    .get(email, universityId);
  if (dup) {
    throw new AppError(
      409,
      'DUPLICATE_ACCOUNT',
      'An account with that email or university ID already exists.'
    );
  }

  const now = new Date().toISOString();
  const passwordHash = hashPassword(password);
  const info = db
    .prepare(
      `INSERT INTO users (name, email, university_id, role, department, password_hash, created_at)
       VALUES (?, ?, ?, 'student', ?, ?, ?)`
    )
    .run(name, email, universityId, department, passwordHash, now);

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  const { rawToken, tokenHash } = createSessionToken(config.sessionSecret);
  const expiresAt = new Date(
    Date.now() + config.sessionTtlHours * 3600 * 1000
  ).toISOString();

  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, user.id, expiresAt, now);

  return {
    user: sanitizeUser(user, []),
    rawToken,
  };
}

export function loginUser(db, payload, config) {
  const email = String(payload.email ?? '').trim().toLowerCase();
  const password = String(payload.password ?? '');

  if (!email || !password) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Email and password are required.');
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
  }

  const now = new Date().toISOString();
  const { rawToken, tokenHash } = createSessionToken(config.sessionSecret);
  const expiresAt = new Date(
    Date.now() + config.sessionTtlHours * 3600 * 1000
  ).toISOString();

  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, user.id, expiresAt, now);

  const certs = getUserCertifications(db, user.id);
  return {
    user: sanitizeUser(user, certs),
    rawToken,
  };
}

export function logoutUser(db, rawToken, config) {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken, config.sessionSecret);
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

export function getUserFromToken(db, rawToken, config) {
  if (!rawToken) return null;
  const tokenHash = hashSessionToken(rawToken, config.sessionSecret);
  const now = new Date().toISOString();

  const row = db
    .prepare(
      `SELECT u.*
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .get(tokenHash, now);

  if (!row) return null;
  const certs = getUserCertifications(db, row.id);
  return sanitizeUser(row, certs);
}

export function listUsersWithCertifications(db) {
  const users = db
    .prepare(
      `SELECT id, name, email, university_id, role, department, created_at
       FROM users
       ORDER BY role DESC, name ASC`
    )
    .all();

  const allCerts = db
    .prepare(
      `SELECT id, user_id, tier_code AS tierCode, status, granted_at AS grantedAt, notes
       FROM certifications
       ORDER BY tier_code ASC`
    )
    .all();

  const certsByUser = new Map();
  for (const cert of allCerts) {
    if (!certsByUser.has(cert.user_id)) certsByUser.set(cert.user_id, []);
    certsByUser.get(cert.user_id).push({
      id: cert.id,
      tierCode: cert.tierCode,
      status: cert.status,
      grantedAt: cert.grantedAt,
      notes: cert.notes,
    });
  }

  return users.map((u) => sanitizeUser(u, certsByUser.get(u.id) ?? []));
}

export function upsertCertification(db, technician, payload) {
  if (technician.role !== 'technician') {
    throw new AppError(403, 'FORBIDDEN', 'Only lab technicians can manage safety certifications.');
  }

  const userId = Number(payload.userId);
  const tierCode = String(payload.tierCode ?? '').trim();
  const status = payload.status === 'revoked' ? 'revoked' : 'active';
  const notes = String(payload.notes ?? '').trim().slice(0, 200);

  if (!Number.isInteger(userId) || userId <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Valid target user is required.');
  }
  if (!Object.hasOwn(SAFETY_TIERS, tierCode)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid safety certification tier.');
  }

  const targetUser = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
  if (!targetUser) {
    throw new AppError(404, 'NOT_FOUND', 'User not found.');
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO certifications (user_id, tier_code, granted_by, status, granted_at, notes)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, tier_code) DO UPDATE SET
       status = excluded.status,
       granted_by = excluded.granted_by,
       granted_at = excluded.granted_at,
       notes = excluded.notes`
  ).run(userId, tierCode, technician.id, status, now, notes);

  return getUserCertifications(db, userId);
}
