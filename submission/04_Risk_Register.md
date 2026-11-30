# Risk Information Sheet / Risk Register — PulseLab

**Student:** `[Student Name]` | **Roll Number:** `[Roll Number]` | **Cohort:** `[Cohort]` | **Course:** `[Course / Institution]`

---

## Risk Matrix Scale
- **Probability**: Low (1), Medium (2), High (3)
- **Impact**: Low (1), Medium (2), High (3)
- **Risk Exposure Score** = Probability × Impact (1–9)

| Risk ID | Category | Risk Description | Prob. | Impact | Score | Mitigation Strategy | Contingency Plan | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **R-01** | Concurrency / Data Integrity | Two users submit overlapping bookings for the same instrument and slot simultaneously, causing a race-condition double booking. | 2 | 3 | **6** | Wrap overlap query + insert inside an explicit SQLite `BEGIN IMMEDIATE` transaction in `bookingService.js`. | Reject the second transaction with `409 SLOT_CONFLICT` and refresh the timeline UI. | Mitigated & Tested |
| **R-02** | Safety / Compliance | Untrained student reserves hazardous laser, high-voltage, or biosafety instrument without required lab clearance. | 3 | 3 | **9** | Enforce server-side `required_tier` check against `certifications` (`status = 'active'`) before booking creation; display tier badges in UI. | Technicians can revoke clearance instantly in Lab Console and cancel unverified bookings. | Mitigated & Tested |
| **R-03** | Operational Continuity | An instrument breaks down after students have already reserved future slots, causing wasted student lab trips. | 2 | 2 | **4** | Automatically populate `flag_note` on all upcoming `confirmed` bookings whenever `instrumentService` or `faultService` sets status to `maintenance`/`offline`. | Display amber warning banner in student Bookings view so students reschedule early. | Mitigated & Tested |
| **R-04** | Security | Weak password storage, session forgery, or XSS injection via user-entered fault descriptions or booking purposes. | 2 | 3 | **6** | Use per-user salted `scrypt` hashing, HMAC-SHA256 `HttpOnly` cookies, parameterized SQLite queries, security headers, and `escapeHtml()` in all DOM templates. | Rotate `SESSION_SECRET` to invalidate all active sessions immediately. | Mitigated |
| **R-05** | Scope / Dependency | External npm package incompatibilities or network outages break local evaluation or deployment builds. | 2 | 2 | **4** | Build strictly on Node.js `v22.5+` built-in modules (`node:http`, `node:sqlite`, `node:crypto`, `node:test`) with zero external runtime dependencies. | Run via included `Dockerfile` for identical runtime behavior on any host. | Mitigated |
| **R-06** | Persistence / Deployment | Ephemeral container filesystems on free PaaS tiers wipe `data/pulselab.db` on redeploy. | 3 | 2 | **6** | Document persistent volume mount (`/app/data`) in `README.md` and `Dockerfile`; auto-reseed demo data when DB is empty. | Mount persistent disk on Render/Fly/Docker host before production classroom rollout. | Documented |
