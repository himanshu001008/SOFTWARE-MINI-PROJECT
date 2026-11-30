import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const SAFETY_TIERS = {
  'tier-1-general': 'Tier 1 — General Lab Orientation',
  'tier-2-electronics': 'Tier 2 — High-Voltage & Electronics Bench',
  'tier-3-fabrication': 'Tier 3 — Laser, CNC & Thermal Fabrication',
  'tier-4-bio': 'Tier 4 — Wet Lab & Biosafety Level 1',
};

/**
 * Opens the SQLite database, enables foreign keys and WAL mode, and applies
 * idempotent schema migrations.
 */
export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      university_id TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK(role IN ('student', 'technician')),
      department TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS certifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      tier_code TEXT NOT NULL,
      granted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      status TEXT NOT NULL CHECK(status IN ('active', 'revoked')) DEFAULT 'active',
      granted_at TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      UNIQUE(user_id, tier_code)
    );

    CREATE TABLE IF NOT EXISTS instruments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      lab_room TEXT NOT NULL,
      description TEXT NOT NULL,
      specs TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('operational', 'maintenance', 'offline')) DEFAULT 'operational',
      required_tier TEXT,
      max_slot_minutes INTEGER NOT NULL DEFAULT 180,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instrument_id INTEGER NOT NULL REFERENCES instruments(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      booking_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      purpose TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('confirmed', 'checked_in', 'completed', 'cancelled')) DEFAULT 'confirmed',
      flag_note TEXT NOT NULL DEFAULT '',
      cancel_reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fault_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instrument_id INTEGER NOT NULL REFERENCES instruments(id) ON DELETE CASCADE,
      reported_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('low', 'medium', 'high', 'critical')),
      status TEXT NOT NULL CHECK(status IN ('open', 'in_progress', 'resolved')) DEFAULT 'open',
      resolution_notes TEXT NOT NULL DEFAULT '',
      assigned_to INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_bookings_inst_date
      ON bookings(instrument_id, booking_date, status);
    CREATE INDEX IF NOT EXISTS idx_bookings_user
      ON bookings(user_id, booking_date);
    CREATE INDEX IF NOT EXISTS idx_faults_inst_status
      ON fault_reports(instrument_id, status);
    CREATE INDEX IF NOT EXISTS idx_certs_user
      ON certifications(user_id, status);
  `);

  return db;
}
