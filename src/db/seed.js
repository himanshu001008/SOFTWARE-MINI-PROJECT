import { fileURLToPath } from 'node:url';
import { getConfig } from '../config.js';
import { openDatabase } from './database.js';
import { hashPassword } from '../utils/security.js';

function formatDateOffset(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Seeds clearly fictional demo data when the database has no users yet.
 * Safe to invoke repeatedly.
 */
export function seedDatabase(db) {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (existing.count > 0) {
    return { seeded: false };
  }

  const now = new Date().toISOString();
  const today = formatDateOffset(0);
  const tomorrow = formatDateOffset(1);
  const dayAfter = formatDateOffset(2);
  const yesterday = formatDateOffset(-1);
  const twoDaysAgo = formatDateOffset(-2);

  // Fictional demo accounts with clearly labeled demo credentials
  const studentPass = hashPassword('DemoStudent!2026');
  const techPass = hashPassword('DemoTech!2026');

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, university_id, role, department, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const priyaId = insertUser.run(
    'Priya Nair',
    'priya.nair@demo.pulselab.edu',
    'STU-2026-101',
    'student',
    'Electrical & Computer Engineering',
    studentPass,
    now
  ).lastInsertRowid;

  const rohanId = insertUser.run(
    'Rohan Kulkarni',
    'rohan.k@demo.pulselab.edu',
    'STU-2026-102',
    'student',
    'Mechanical Engineering',
    studentPass,
    now
  ).lastInsertRowid;

  const meeraId = insertUser.run(
    'Meera Deshmukh',
    'meera.d@demo.pulselab.edu',
    'STU-2026-103',
    'student',
    'Biotechnology',
    studentPass,
    now
  ).lastInsertRowid;

  const vikramId = insertUser.run(
    'Vikram Sen',
    'vikram.sen@demo.pulselab.edu',
    'TECH-2026-001',
    'technician',
    'Central Instrumentation Facility',
    techPass,
    now
  ).lastInsertRowid;

  const insertCert = db.prepare(`
    INSERT INTO certifications (user_id, tier_code, granted_by, status, granted_at, notes)
    VALUES (?, ?, ?, 'active', ?, ?)
  `);

  insertCert.run(priyaId, 'tier-1-general', vikramId, now, 'Completed Fall orientation quiz');
  insertCert.run(priyaId, 'tier-2-electronics', vikramId, now, 'Bench power & ESD practical verified');
  insertCert.run(rohanId, 'tier-1-general', vikramId, now, 'Completed Fall orientation quiz');
  insertCert.run(rohanId, 'tier-3-fabrication', vikramId, now, 'Laser interlock & fume extraction check');
  insertCert.run(meeraId, 'tier-1-general', vikramId, now, 'Completed Fall orientation quiz');
  insertCert.run(meeraId, 'tier-4-bio', vikramId, now, 'BSL-1 autoclave & PPE sign-off');

  const insertInst = db.prepare(`
    INSERT INTO instruments (
      code, name, category, lab_room, description, specs, status,
      required_tier, max_slot_minutes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const oscId = insertInst.run(
    'ECE-OSC-01',
    'Keysight 4-Channel Mixed-Signal Oscilloscope',
    'Electronics',
    'Engineering Block B-204',
    '1 GHz bandwidth mixed-signal scope with 16 digital logic channels and serial protocol decode.',
    '1 GHz BW • 5 GSa/s • I2C/SPI/UART Decode • 4 Analog + 16 Digital Ch',
    'operational',
    'tier-2-electronics',
    180,
    now,
    now
  ).lastInsertRowid;

  const smdId = insertInst.run(
    'ECE-SMD-02',
    'Precision SMD Rework & Reflow Station',
    'Electronics',
    'Engineering Block B-204',
    'Temperature-controlled hot-air rework and digital preheater bench for fine-pitch PCB assembly.',
    '100°C–480°C Closed-Loop • ESD Safe • Stereo Microscope Included',
    'operational',
    'tier-2-electronics',
    120,
    now,
    now
  ).lastInsertRowid;

  const laserId = insertInst.run(
    'FAB-LAS-01',
    'Epilog Fusion Pro 60W CO2 Laser Cutter',
    'Fabrication',
    'Makerspace Hall M-102',
    'High-speed CO2 laser cutter for acrylic, plywood, Delrin, and anodized aluminum marking.',
    '600x400 mm Bed • 60W CO2 • HEPA Fume Extractor • Rotary Attachment',
    'operational',
    'tier-3-fabrication',
    120,
    now,
    now
  ).lastInsertRowid;

  const slaId = insertInst.run(
    'FAB-SLA-03',
    'Formlabs Form 4 Stereolithography Printer',
    'Fabrication',
    'Makerspace Hall M-105',
    'High-detail resin 3D printer with automated wash and UV post-cure station.',
    '200x125x210 mm Build • 50 µm XY • Engineering Tough & Clear Resins',
    'maintenance',
    'tier-3-fabrication',
    240,
    now,
    now
  ).lastInsertRowid;

  const gpuId = insertInst.run(
    'CS-GPU-01',
    'Dual-GPU Deep Learning Workstation',
    'Computing',
    'Innovation Wing C-310',
    'Dedicated local compute node for model training, CUDA profiling, and computer vision benchmarks.',
    '2x RTX 4090 (48 GB VRAM) • 128 GB DDR5 • 4 TB NVMe Scratch',
    'operational',
    'tier-1-general',
    240,
    now,
    now
  ).lastInsertRowid;

  const specId = insertInst.run(
    'BIO-SPEC-01',
    'UV-Vis Dual-Beam Spectrophotometer',
    'Chemistry & Bio',
    'Life Sciences Lab L-114',
    'Precision absorbance and kinetics analyzer for enzyme assays and nanoparticle characterization.',
    '190–1100 nm • 1 nm Spectral Bandpass • Peltier Temp Control',
    'operational',
    'tier-4-bio',
    120,
    now,
    now
  ).lastInsertRowid;

  const optId = insertInst.run(
    'OPT-MIC-01',
    'Digital Optical Inspection Microscope',
    'Optics',
    'Engineering Block B-208',
    'Benchtop inspection microscope with coaxial illumination and calibrated measurement overlay.',
    '7x–90x Continuous Zoom • 12 MP Camera • No Hazardous Lasers',
    'operational',
    null,
    180,
    now,
    now
  ).lastInsertRowid;

  const cncId = insertInst.run(
    'FAB-CNC-02',
    'Desktop 3-Axis Aluminum CNC Mill',
    'Fabrication',
    'Makerspace Hall M-102',
    'Enclosed precision CNC mill for soft metals, FR4 PCBs, and engineering plastics.',
    '220x180x110 mm Travel • 24,000 RPM Spindle • Enclosure Interlock',
    'offline',
    'tier-3-fabrication',
    180,
    now,
    now
  ).lastInsertRowid;

  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      instrument_id, user_id, booking_date, start_time, end_time,
      purpose, status, flag_note, cancel_reason, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Past completed bookings
  insertBooking.run(
    oscId,
    priyaId,
    twoDaysAgo,
    '10:00',
    '12:00',
    'SPI bus timing verification for Capstone motor controller',
    'completed',
    '',
    '',
    now,
    now
  );
  insertBooking.run(
    gpuId,
    priyaId,
    yesterday,
    '14:00',
    '17:00',
    'Fine-tuning YOLOv8 defect detector on PCB dataset',
    'completed',
    '',
    '',
    now,
    now
  );
  insertBooking.run(
    laserId,
    rohanId,
    yesterday,
    '09:00',
    '11:00',
    'Cutting 4 mm acrylic chassis plates for rover prototype',
    'completed',
    '',
    '',
    now,
    now
  );
  insertBooking.run(
    specId,
    meeraId,
    twoDaysAgo,
    '11:00',
    '13:00',
    'Protein concentration standard curve calibration',
    'completed',
    '',
    '',
    now,
    now
  );

  // Today and upcoming confirmed bookings
  insertBooking.run(
    oscId,
    priyaId,
    today,
    '10:00',
    '12:00',
    'Debug CAN transceiver differential signal integrity',
    'confirmed',
    '',
    '',
    now,
    now
  );
  insertBooking.run(
    gpuId,
    rohanId,
    today,
    '13:00',
    '16:00',
    'Run FEA surrogate inference benchmarks',
    'confirmed',
    '',
    '',
    now,
    now
  );
  insertBooking.run(
    optId,
    priyaId,
    tomorrow,
    '09:30',
    '11:00',
    'Inspect BGA solder joint fillets on Rev-B board',
    'confirmed',
    '',
    '',
    now,
    now
  );
  insertBooking.run(
    laserId,
    rohanId,
    tomorrow,
    '14:00',
    '15:30',
    'Engrave instrument housing panels',
    'confirmed',
    '',
    '',
    now,
    now
  );
  insertBooking.run(
    specId,
    meeraId,
    dayAfter,
    '10:00',
    '12:00',
    'Time-course absorbance measurements for Batch 4',
    'confirmed',
    '',
    '',
    now,
    now
  );
  insertBooking.run(
    slaId,
    rohanId,
    tomorrow,
    '10:00',
    '12:00',
    'Print microfluidic manifold test block',
    'confirmed',
    'Instrument placed in maintenance — confirm rescheduling with lab technician.',
    '',
    now,
    now
  );

  const insertFault = db.prepare(`
    INSERT INTO fault_reports (
      instrument_id, reported_by, title, description, severity, status,
      resolution_notes, assigned_to, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertFault.run(
    slaId,
    rohanId,
    'Resin tank optical window shows clouding',
    'Scratches and resin hazing on the lower optical film are causing failed supports on left quadrant.',
    'high',
    'in_progress',
    'Replacement resin tank ordered from vendor; bench temporarily set to maintenance.',
    vikramId,
    now,
    now
  );

  insertFault.run(
    cncId,
    vikramId,
    'Spindle Z-axis limit switch intermittent fault',
    'Homing routine occasionally stalls at top Z travel; switch harness needs replacement.',
    'critical',
    'open',
    '',
    vikramId,
    now,
    now
  );

  insertFault.run(
    smdId,
    priyaId,
    'Fine-tip 0.8 mm nozzle missing from rack',
    'Standard 2 mm and 4 mm nozzles are present, but 0.8 mm hot-air nozzle is missing from tray.',
    'low',
    'open',
    '',
    null,
    now,
    now
  );

  insertFault.run(
    oscId,
    priyaId,
    'Channel 3 probe compensation drift',
    '10x passive probe on Channel 3 showed overshoot on 1 kHz square test wave.',
    'medium',
    'resolved',
    'Recalibrated trimmer capacitor and replaced damaged ground spring clip.',
    vikramId,
    now,
    now
  );

  return { seeded: true };
}

const isMain =
  process.argv[1] && pathResolveEqual(process.argv[1], fileURLToPath(import.meta.url));

function pathResolveEqual(a, b) {
  return a === b;
}

if (isMain) {
  const cfg = getConfig();
  const db = openDatabase(cfg.dbPath);
  const result = seedDatabase(db);
  console.log(result.seeded ? 'Seeded PulseLab database.' : 'Database already seeded.');
  db.close();
}
