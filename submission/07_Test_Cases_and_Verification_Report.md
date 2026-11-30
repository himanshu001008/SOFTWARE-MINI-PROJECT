# Test Cases & Verification Report — PulseLab

**Student:** `[Student Name]` | **Roll Number:** `[Roll Number]` | **Cohort:** `[Cohort]` | **Course:** `[Course / Institution]`  
**Verification Date:** 2026-11-30  
**Runtime:** Node.js `v26.10.0`, Google Chrome `158.0.8127.37`

---

## 1. Automated Unit & Integration Test Matrix

Executed via `npm run check && npm test` (5/5 tests passing, 0 failures, 0 skipped):

| Test ID | Suite | Scenario & Input | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- |
| **TC-01** | `tests/api.test.js` | `GET /api/health` and `GET /api/instruments?category=Electronics` | HTTP 200, `instrumentsCount = 8`, 2 Electronics instruments returned | HTTP 200, `instrumentsCount: 8`, 2 items | **PASS** |
| **TC-02** | `tests/api.test.js` | `POST /api/bookings` without session cookie | HTTP 401 `UNAUTHENTICATED` | HTTP 401 returned | **PASS** |
| **TC-03** | `tests/api.test.js` | Register new student (`POST /api/auth/register`) and attempt booking `ECE-OSC-01` (requires `tier-2-electronics`) | HTTP 201 on registration; HTTP 403 `CERTIFICATION_REQUIRED` on booking | HTTP 201 & HTTP 403 `CERTIFICATION_REQUIRED` | **PASS** |
| **TC-04** | `tests/api.test.js` | Uncertified student books open-access `OPT-MIC-01`; second user attempts overlapping `11:00–12:00` slot | First booking returns HTTP 201; overlapping booking returns HTTP 409 `SLOT_CONFLICT` | HTTP 201 & HTTP 409 `SLOT_CONFLICT` | **PASS** |
| **TC-05** | `tests/api.test.js` | Booking status transitions `confirmed -> checked_in -> completed` | Each valid transition returns HTTP 200 with updated status | Both transitions returned HTTP 200 | **PASS** |
| **TC-06** | `tests/api.test.js` | Technician grants `tier-2-electronics` to student (`POST /api/certifications`); student re-books `ECE-OSC-01` | Certification saved (HTTP 200); subsequent `ECE-OSC-01` booking succeeds (HTTP 201) | HTTP 200 & HTTP 201 | **PASS** |
| **TC-07** | `tests/api.test.js` | Student attempts technician-only `POST /api/instruments` | Rejected with HTTP 403 `FORBIDDEN` | HTTP 403 returned | **PASS** |
| **TC-08** | `tests/api.test.js` | Student logs fault (`POST /api/faults`); technician triages (`PATCH /api/faults/:id`) setting instrument to `maintenance` | Upcoming confirmed booking receives maintenance `flagNote`; new bookings blocked with `409 INSTRUMENT_UNAVAILABLE` | Flag note populated & HTTP 409 returned | **PASS** |
| **TC-09** | `tests/services.test.js` | Booking outside `08:00–20:00` or exceeding `maxSlotMinutes` (`180` min); valid booking followed by cancellation | Throws `OUTSIDE_HOURS`, `DURATION_EXCEEDED`; cancel sets `status = 'cancelled'` & `cancelReason` | All assertions passed | **PASS** |
| **TC-10** | `tests/services.test.js` | Filter `status=maintenance` (`FAB-SLA-03`) then restore `operational` as technician | Restoring `operational` clears `flag_note` on upcoming bookings | `flaggedCount === 0` verified | **PASS** |

---

## 2. Browser UI & Responsive Layout Verification

Executed against a live PulseLab server in headless Google Chrome 158 via Chrome DevTools Protocol:

| Check ID | Viewport | Workflow Verified | Expected Result | Actual Status |
| --- | --- | --- | --- | --- |
| **UI-01** | Desktop (`1440x900`) | Load Instrument Catalog | 8 cards render, zero runtime exceptions, `scrollWidth === 1440` (no horizontal overflow) | **PASS** |
| **UI-02** | Desktop (`1440x900`) | Demo Student sign-in (`Priya Nair`) + open `ECE-OSC-01` timeline modal + book future slot | Login pill updates, verified Tier 2 badge shown, booking created and visible under Bookings tab | **PASS** |
| **UI-03** | Desktop (`1440x900`) | Navigate Faults tab, sign out, sign in as Technician (`Vikram Sen`), open Lab Console | Fault tickets render; Technician Operations Console renders analytics bars, 4-card safety matrix, student roster, and status controls | **PASS** |
| **UI-04** | Mobile (`390x844`) | Catalog layout + mobile hamburger drawer toggle | Zero horizontal overflow (`scrollWidth === 390`), header controls stay single-row, drawer opens cleanly | **PASS** |
