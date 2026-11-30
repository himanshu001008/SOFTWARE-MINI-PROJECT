# COCOMO II Software Cost & Effort Estimate — PulseLab

**Student:** `[Student Name]` | **Roll Number:** `[Roll Number]` | **Cohort:** `[Cohort]` | **Course:** `[Course / Institution]`

> [!NOTE]
> The COCOMO II Post-Architecture calculation below is an **estimate** using calibrated industrial constants ($A = 2.94$, $B = 0.91$) paired with the actual measured size of the implemented PulseLab codebase.

---

## 1. Codebase Size Measurement

Measured line counts across the delivered PulseLab repository (`wc -l`):

| Component | Measured Lines | Notes |
| --- | ---: | --- |
| Backend JavaScript (`src/**/*.js`) | 2,141 | Server, SQLite schema/seed, services, utilities |
| Frontend JavaScript (`public/js/*.js`) | 1,670 | API client, UI components, SPA controller |
| Frontend Markup & CSS (`public/index.html`, `public/styles.css`) | 1,012 | Semantic shell and responsive stylesheet |
| Automated Tests (`tests/*.js`) | 381 | Unit and HTTP API integration tests |
| **Total Raw Lines** | **5,204** | **21 source files** |

**Estimated Logical SLOC for COCOMO II Sizing:**
- Application JavaScript lines (`src/` + `public/js/`) = 3,811 raw lines.
- Applying a standard 15% deduction for blank lines and comments yields **~3,239 logical SLOC** (`Size = 3.24 KSLOC`).

---

## 2. Scale Factors ($SF_j$)

| Factor | Rating | Value | Rationale |
| --- | --- | ---: | --- |
| **PREC** (Precedentedness) | High | 2.48 | Web CRUD + scheduling domain patterns are well understood |
| **FLEX** (Development Flexibility) | High | 2.03 | Team/student chose architecture and UI layout freely |
| **RESL** (Architecture / Risk Resolution) | High | 2.83 | Concurrency and auth risks resolved upfront in design |
| **TEAM** (Team Cohesion) | Very High | 1.10 | Single lead developer workflow with zero handoff friction |
| **PMAT** (Process Maturity) | Nominal | 4.68 | Structured SRS, tests, and verification checklist followed |
| **Sum ($\sum SF_j$)** | | **13.12** | |

$$E = B + 0.01 \times \sum_{j=1}^{5} SF_j = 0.91 + 0.01 \times 13.12 = 1.0412$$

---

## 3. Effort Multipliers ($EM_i$)

| Driver | Rating | Multiplier | Rationale |
| --- | --- | ---: | --- |
| **RELY** (Required Reliability) | Nominal | 1.00 | Academic mini-project; transactional booking correctness |
| **DATA** (Database Size) | Low | 0.90 | Lightweight 6-table SQLite schema |
| **CPLX** (Product Complexity) | Nominal | 1.00 | Standard REST + slot overlap logic |
| **RUSE** (Developed for Reusability) | Nominal | 1.00 | Modular services; not packaged as a generic library |
| **DOCU** (Documentation Match) | High | 1.11 | Full SRS, UML, Risk, EVA, COCOMO, and Test artifacts |
| **TIME** (Execution Time Constraint) | Nominal | 1.00 | Standard local/container CPU budget |
| **STOR** (Main Storage Constraint) | Nominal | 1.00 | Standard memory footprint |
| **PVOL** (Platform Volatility) | Low | 0.87 | Stable Node.js built-ins and standard HTML/CSS |
| **ACAP** (Analyst Capability) | High | 0.85 | Clear domain modeling and edge-case analysis |
| **PCAP** (Programmer Capability) | High | 0.88 | Clean modular implementation |
| **PCON** (Personnel Continuity) | Nominal | 1.00 | Continuous single-session/single-term build |
| **APEX** (Applications Experience) | Nominal | 1.00 | Standard web scheduling domain |
| **PLEX** (Platform Experience) | High | 0.91 | Strong Node.js / SQLite familiarity |
| **LTEX** (Language & Tool Experience) | High | 0.91 | Native ES modules and built-in test runner |
| **TOOL** (Use of Software Tools) | High | 0.90 | Integrated IDE, Chrome DevTools, Node test runner |
| **SITE** (Multisite Development) | Very High | 0.86 | Co-located single workstation |
| **SCED** (Required Dev Schedule) | Nominal | 1.00 | Normal academic timeline |

$$\text{EAF} = \prod_{i=1}^{17} EM_i \approx 0.4167$$

---

## 4. Effort & Schedule Calculation

1. **Effort (Person-Months):**
   $$\text{PM} = 2.94 \times (3.24)^{1.0412} \times 0.4167 = 2.94 \times 3.4008 \times 0.4167 \approx \mathbf{4.17\text{ Person-Months}}$$

2. **Schedule Exponent ($F$) & Duration ($\text{TDEV}$):**
   $$F = 0.28 + 0.2 \times (1.0412 - 0.91) = 0.30624$$
   $$\text{TDEV} = 3.67 \times (4.17)^{0.30624} \approx \mathbf{5.68\text{ Months}}$$

---

## 5. Interpretation Note

COCOMO II is calibrated against enterprise software projects (including formal review boards, multi-team coordination, and 152 hrs/PM baselines). For an academic prototype built without external framework scaffolding and supported by modern developer tooling, actual elapsed effort is substantially lower (~117 hours in our illustrative EVA model), making COCOMO II an upper-bound industrial benchmark rather than a literal student-week prediction.
