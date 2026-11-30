# Project Report — PulseLab

| Field | Value |
| --- | --- |
| **Project Title** | PulseLab — University Shared Lab & Instrument Scheduling Platform |
| **Student Name** | `[Student Name]` |
| **Roll Number** | `[Roll Number]` |
| **Cohort** | `[Cohort]` |
| **Course / Institution** | `[Course / Institution]` |
| **Report Date** | 2026-11-30 |

---

## 1. Executive Summary & Problem Statement

University engineering, computing, and life-science laboratories maintain high-value shared instruments (oscilloscopes, CO2 laser cutters, SLA 3D printers, GPU workstations, UV-Vis spectrophotometers). Informal coordination through spreadsheets, chat threads, or paper logs produces recurring operational problems:

1. **Double-Booking & Wasted Bench Time**: Two students arrive at the same bench without atomic slot locking.
2. **Safety Compliance Gaps**: Students without mandatory lab orientation or hazardous-equipment sign-off attempt to operate high-voltage, laser, or biosafety instruments.
3. **Opaque Downtime & Fault Handling**: Equipment faults are communicated verbally, leaving upcoming reservations unflagged when an instrument goes into maintenance.
4. **Lack of Utilization Visibility**: Lab technicians lack consolidated data on which instruments or categories experience peak demand.

**PulseLab** addresses these gaps with a unified web application featuring conflict-free 30-minute slot scheduling, safety-tier certification gates, fault ticket triage, and real-time utilization analytics.

---

## 2. Target Users & Roles

| Role | Primary Responsibilities | Key Capabilities in PulseLab |
| --- | --- | --- |
| **Student / Researcher** | Conduct coursework, capstone, and research experiments safely | Register/sign in, browse & filter instruments, inspect daily timelines, create/check-in/complete/cancel reservations, view safety clearances, report equipment faults |
| **Lab Technician** | Maintain equipment uptime, enforce safety compliance, triage faults | All student capabilities plus: grant/revoke student safety tiers (`tier-1` to `tier-4`), register new instruments, toggle `operational`/`maintenance`/`offline` status, triage fault tickets, view all-lab reservation schedules |

---

## 3. System Architecture & Design Decisions

PulseLab is implemented as a modular monolithic web application with clean boundaries between transport, domain services, and SQLite persistence:

- **Transport Layer (`src/app.js`, `src/utils/http.js`)**: Node.js `node:http` server serving static SPA assets from `public/` (with path-traversal guards and security headers) and REST JSON endpoints under `/api/*`.
- **Domain Service Layer (`src/services/*`)**:
  - `authService.js`: Per-user salted `scrypt` password hashing, HMAC-SHA256 `HttpOnly` session cookies, registration validation, and technician-managed safety certifications.
  - `instrumentService.js`: Multi-criteria filtering, daily schedule aggregation, and automatic flagging of upcoming confirmed reservations when an instrument moves to `maintenance` or `offline`.
  - `bookingService.js`: Enforces operating hours (`08:00–20:00`), 30-minute increments, instrument `max_slot_minutes` limits, safety-tier prerequisites, and transactional overlap detection using SQLite `BEGIN IMMEDIATE`.
  - `faultService.js`: Severity-ordered fault tracking and atomic fault-triage + instrument-status updates.
  - `analyticsService.js`: Aggregated KPI counts, category demand, and top-utilized instruments.
- **Database Layer (`src/db/database.js`, `src/db/seed.js`)**: Built-in `node:sqlite` (`DatabaseSync`) with foreign keys enabled, WAL journaling, and composite indexes on `(instrument_id, booking_date, status)`.
- **Frontend (`public/index.html`, `public/styles.css`, `public/js/*`)**: Responsive, dependency-free SPA supporting desktop (`1440px`) and mobile (`390px`) layouts, keyboard-accessible modal dialogs, and inline bar visualizations.

### Rationale for Zero Runtime Dependencies
Using Node.js `v26.10.0` built-in modules (`node:http`, `node:sqlite`, `node:crypto`, `node:test`) eliminates supply-chain bloat, guarantees reproducible offline startup for academic evaluation, and produces a lightweight Docker deployment image.

---

## 4. Measured Implementation Inventory

| Layer | Files | Total Lines (incl. blanks/comments) |
| --- | --- | --- |
| Backend (`src/`) | 14 `.js` files | 2,141 |
| Frontend (`public/`) | `index.html`, `styles.css`, 3 `.js` modules | 2,682 |
| Automated Tests (`tests/`) | `api.test.js`, `services.test.js` | 381 |
| **Total Implemented Codebase** | **21 files** | **5,204** |

---

## 5. Verification Summary

- **Syntax Check (`npm run check`)**: Passed across core server, database, and seed modules.
- **Automated Test Suite (`npm test`)**: 5/5 tests passed covering health/catalog, student registration, safety-tier enforcement, overlap conflict rejection (`409 SLOT_CONFLICT`), check-in/completion lifecycle, fault reporting, technician triage, maintenance flagging, and RBAC (`403 FORBIDDEN`).
- **Browser Verification (Headless Google Chrome 158)**: Verified end-to-end rendering, demo login, slot reservation, fault view, technician console, and responsive zero-overflow layout at `1440x900` (desktop) and `390x844` (mobile).

---

## 6. Future Enhancements

- Email or webhook notifications when a confirmed booking is flagged by a maintenance transition.
- Recurring weekly lab-section reservations for teaching assistants.
- CSV/PDF export of monthly instrument utilization logs.
