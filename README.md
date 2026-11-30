# PulseLab — University Shared Lab & Instrument Scheduling Platform

**Student:** `[Student Name]`  
**Roll Number:** `[Roll Number]`  
**Cohort:** `[Cohort]`  
**Course / Institution:** `[Course / Institution]`

PulseLab is a full-stack web application for scheduling shared university laboratory instruments, enforcing safety-certification prerequisites, preventing booking conflicts, and managing equipment fault triage.

---

## Key Features

- **Instrument Grid & Real-Time Status**: Browse instruments across 5 campus lab categories (`Electronics`, `Fabrication`, `Computing`, `Chemistry & Bio`, `Optics`), search by code/name/room/specs, and filter by `operational`, `maintenance`, or `offline` status.
- **30-Minute Conflict-Free Slot Reservation**: Interactive `08:00–20:00` daily timeline picker with transactional SQLite overlap detection (`BEGIN IMMEDIATE`), duration limits, and past-date rejection.
- **Safety Tier Prerequisite Gate**: Instruments tagged with `tier-1-general` through `tier-4-bio` verify active student certifications before permitting reservations.
- **Booking Lifecycle Management**: Check in when starting bench work, mark sessions completed, or cancel upcoming bookings with reason logging. Automatic maintenance flags warn students if an instrument moves offline.
- **Fault Reporting & Technician Triage**: Students and technicians log faults with severity (`low`, `medium`, `high`, `critical`). Technicians triage tickets (`open` -> `in_progress` -> `resolved`) and toggle instrument status (`operational`, `maintenance`, `offline`).
- **Technician Operations Console & Analytics**: Live utilization breakdown by category and instrument, student safety-tier roster management (grant/revoke clearances), and instrument registration.

---

## Architecture & Stack

- **Runtime & Backend**: Node.js `>=22.5.0` (verified on `v26.10.0`), `node:http`, `node:sqlite`, `node:crypto` (`scrypt` password hashing + HMAC-SHA256 `HttpOnly` session cookies). Zero external runtime dependencies.
- **Frontend**: Responsive HTML5, CSS3, and modular ES2019+ JavaScript (`public/index.html`, `public/styles.css`, `public/js/*`).
- **Database**: SQLite with WAL mode and foreign-key enforcement (`src/db/database.js`), auto-seeded with clearly fictional demo data on first start (`src/db/seed.js`).
- **Testing**: `node:test` + `node:assert/strict` (`tests/api.test.js`, `tests/services.test.js`).

---

## Local Setup & Run Instructions

### 1. Prerequisites
- Node.js `22.5.0` or newer (built-in `node:sqlite` support).

### 2. Configure Environment
```bash
cp .env.example .env
```
Edit `.env` and set a strong `SESSION_SECRET` (required in `production`; in `development`, an ephemeral per-process secret is generated if omitted).

### 3. Start the Application
```bash
npm start
```
Open `http://127.0.0.1:3000` in your browser.

On first startup against an empty database, PulseLab automatically creates `data/pulselab.db` and seeds clearly fictional demo accounts and instruments. You can also run seeding explicitly:
```bash
npm run seed
```

### 4. Fictional Demo Accounts
All accounts below are fictional evaluation profiles built into `src/db/seed.js`:

| Role | Name | Email | Password | Safety Clearances |
| --- | --- | --- | --- | --- |
| Student | Priya Nair | `priya.nair@demo.pulselab.edu` | `DemoStudent!2026` | `tier-1-general`, `tier-2-electronics` |
| Student | Rohan Kulkarni | `rohan.k@demo.pulselab.edu` | `DemoStudent!2026` | `tier-1-general`, `tier-3-fabrication` |
| Student | Meera Deshmukh | `meera.d@demo.pulselab.edu` | `DemoStudent!2026` | `tier-1-general`, `tier-4-bio` |
| Technician | Vikram Sen | `vikram.sen@demo.pulselab.edu` | `DemoTech!2026` | All tiers (Technician role) |

---

## Running Checks & Tests

```bash
npm run check
npm test
```

- `tests/services.test.js`: Unit tests for booking hours, max slot caps, cancellation, and maintenance-flag cleanup.
- `tests/api.test.js`: End-to-end HTTP integration tests covering authentication, RBAC, safety certification gating, conflict prevention, and fault triage.

---

## Deployment Guide

### Option A: Docker
```bash
docker build -t pulselab:latest .
docker run -d -p 3000:3000 \
  -e NODE_ENV=production \
  -e SESSION_SECRET="replace-with-32-plus-char-random-secret" \
  -v pulselab_data:/app/data \
  pulselab:latest
```
Health check endpoint: `GET /api/health`

### Option B: Render (`render.yaml`)
1. Push the `PulseLab` directory to a Git repository authorized in your Render account.
2. Create a Blueprint service using [`render.yaml`](./render.yaml).
3. Attach a persistent disk mounted at `/app/data` if you want SQLite reservations to persist across container restarts.

---

## Submission Artifacts

All software engineering documentation is located in [`submission/`](./submission):
- [`01_Project_Report.md`](./submission/01_Project_Report.md)
- [`02_Software_Requirements_Specification.md`](./submission/02_Software_Requirements_Specification.md)
- [`03_UML_Diagrams.md`](./submission/03_UML_Diagrams.md)
- [`04_Risk_Register.md`](./submission/04_Risk_Register.md)
- [`05_Earned_Value_Analysis.md`](./submission/05_Earned_Value_Analysis.md)
- [`06_COCOMO_II_Estimate.md`](./submission/06_COCOMO_II_Estimate.md)
- [`07_Test_Cases_and_Verification_Report.md`](./submission/07_Test_Cases_and_Verification_Report.md)
- [`08_Demo_Walkthrough_Script.md`](./submission/08_Demo_Walkthrough_Script.md)
