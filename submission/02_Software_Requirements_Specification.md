# Software Requirements Specification (SRS) — PulseLab

**Student:** `[Student Name]` | **Roll Number:** `[Roll Number]` | **Cohort:** `[Cohort]` | **Course:** `[Course / Institution]`  
**Version:** 1.0 (Aligned with implemented `v1.0.0` release)

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification defines the functional, non-functional, interface, and data requirements for **PulseLab**, a web-based shared laboratory instrument scheduling and maintenance tracking platform.

### 1.2 Scope
PulseLab covers instrument discovery, safety certification verification, conflict-free 30-minute slot reservation (`08:00–20:00`), reservation lifecycle management (`confirmed`, `checked_in`, `completed`, `cancelled`), equipment fault reporting/triage, and utilization analytics across campus labs.

### 1.3 Definitions & Safety Tiers
- `tier-1-general`: Tier 1 — General Lab Orientation
- `tier-2-electronics`: Tier 2 — High-Voltage & Electronics Bench
- `tier-3-fabrication`: Tier 3 — Laser, CNC & Thermal Fabrication
- `tier-4-bio`: Tier 4 — Wet Lab & Biosafety Level 1

---

## 2. Overall Description

### 2.1 User Classes
1. **Unauthenticated Visitor**: Can browse the public instrument catalog, filter by category/status, view daily occupancy timelines, and view the fault maintenance log. Cannot reserve slots or submit faults.
2. **Student (`role = 'student'`)**: Authenticated academic user who can reserve operational instruments for which they hold required safety tiers, manage their own bookings, view their safety certification matrix, and submit fault reports.
3. **Lab Technician (`role = 'technician'`)**: Privileged staff user who holds full safety clearance, can view all bookings, register/update instruments, manage student safety certifications, and triage fault tickets.

### 2.2 Operating Environment
- Server: Node.js `>=22.5.0` on macOS/Linux/Docker with SQLite persistence.
- Client: Modern desktop and mobile web browsers (verified on Google Chrome 158 at `1440x900` and `390x844`).

---

## 3. Functional Requirements

### FR-1: Authentication & Session Management
- **FR-1.1**: The system shall allow new students to register (`POST /api/auth/register`) with unique `email` and `universityId`, `name` (2–80 chars), `department`, and `password` (>= 8 chars).
- **FR-1.2**: Passwords shall be stored using per-user random salt and `scrypt` hashing (`salt:hex`).
- **FR-1.3**: Successful login/registration shall issue an `HttpOnly`, `SameSite=Lax` session cookie (`pulselab_session`) whose HMAC-SHA256 digest is persisted in `sessions`.

### FR-2: Instrument Catalog & Status Management
- **FR-2.1**: Users shall search instruments by name, code, lab room, or specs, and filter by `category` and `status` (`operational`, `maintenance`, `offline`).
- **FR-2.2**: Selecting an instrument shall display its specifications, safety tier requirement, open fault count, and daily `08:00–20:00` slot occupancy for any chosen date.
- **FR-2.3**: Technicians shall create new instruments (`POST /api/instruments`) and update instrument status (`PATCH /api/instruments/:id`).
- **FR-2.4**: Transitioning an instrument from `operational` to `maintenance` or `offline` shall automatically attach a warning `flag_note` to all upcoming `confirmed` bookings for that instrument. Restoring `operational` status clears those flags.

### FR-3: Safety Certification Gate
- **FR-3.1**: When an instrument specifies `required_tier`, student reservation requests shall be rejected with `403 CERTIFICATION_REQUIRED` unless the student holds an `active` record for that `tier_code`.
- **FR-3.2**: Technicians shall grant or revoke student safety certifications (`POST /api/certifications`).

### FR-4: Conflict-Free Slot Reservation & Lifecycle
- **FR-4.1**: Reservations shall only accept dates `>= today`, times within `08:00–20:00` on `:00` or `:30` boundaries, `startTime < endTime`, and total duration `<= instrument.max_slot_minutes`.
- **FR-4.2**: Reservations on `maintenance` or `offline` instruments shall be rejected with `409 INSTRUMENT_UNAVAILABLE`.
- **FR-4.3**: Overlapping reservations (`existing.start_time < new_end AND existing.end_time > new_start` for `confirmed`/`checked_in` bookings) shall be rejected atomically inside a `BEGIN IMMEDIATE` SQLite transaction with `409 SLOT_CONFLICT`.
- **FR-4.4**: Booking owners or technicians may transition bookings `confirmed -> checked_in -> completed` or cancel active bookings (`POST /api/bookings/:id/cancel`) with a reason string.

### FR-5: Fault Reporting & Triage
- **FR-5.1**: Authenticated users shall submit fault reports (`POST /api/faults`) with severity (`low`, `medium`, `high`, `critical`), summary, and description.
- **FR-5.2**: Technicians shall update fault ticket status (`open`, `in_progress`, `resolved`), record resolution notes, and optionally update the associated instrument's status (`PATCH /api/faults/:id`).

### FR-6: Analytics & Console
- **FR-6.1**: Authenticated users shall view live KPIs, category booking counts, and top-utilized instruments (`GET /api/analytics`).

---

## 4. Non-Functional Requirements

- **NFR-1 Security**: No plaintext passwords or secret keys in source control; `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, HTML escaping on all rendered fields, parameterized SQL queries throughout.
- **NFR-2 Reliability**: Transactional booking conflict checks prevent race conditions; graceful `SIGINT`/`SIGTERM` shutdown closes HTTP and SQLite handles cleanly.
- **NFR-3 Usability & Accessibility**: Skip-to-content link, semantic landmarks, ARIA dialog roles, keyboard Escape handling, clear empty/loading/error states, and zero horizontal overflow on `390px` mobile and `1440px` desktop viewports.
- **NFR-4 Maintainability**: Modular separation across `src/db`, `src/services`, `src/utils`, and `public/js`, backed by automated API and unit tests.
