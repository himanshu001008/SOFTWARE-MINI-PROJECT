# Earned Value Analysis (EVA) — PulseLab

**Student:** `[Student Name]` | **Roll Number:** `[Roll Number]` | **Cohort:** `[Cohort]` | **Course:** `[Course / Institution]`

> [!NOTE]
> The schedule baseline, effort hours, and illustrative hourly rate below represent an **estimated academic project-tracking example** structured across six weekly sprints for PulseLab. They are not billed commercial figures.

---

## 1. Baseline Assumptions

- **Total Planned Scope (BAC):** 120 effort-hours across 6 planned deliverables (Weeks 1–6).
- **Illustrative Academic Cost Rate:** \$50 / hour (used solely to express monetary EVA equivalents; BAC = \$6,000).
- **Measurement Method:** 0/100 milestone completion per sprint work package (a work package earns 100% EV only upon passing verification).

---

## 2. Sprint-by-Sprint Baseline & Actuals (Estimates)

| Sprint / Week | Work Package | Planned Value (PV, hrs) | Earned Value (EV, hrs) | Actual Cost (AC, hrs) | PV (\$) | EV (\$) | AC (\$) | Status |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Week 1 | Requirements, SRS & SQLite Schema | 16 | 16 | 15 | \$800 | \$800 | \$750 | Completed |
| Week 2 | Auth (`scrypt`/sessions) & Instrument Services | 22 | 22 | 21 | \$1,100 | \$1,100 | \$1,050 | Completed |
| Week 3 | Conflict-Free Booking Engine & Fault Triage API | 24 | 24 | 26 | \$1,200 | \$1,200 | \$1,300 | Completed |
| Week 4 | Responsive SPA Frontend & Timeline Picker | 28 | 28 | 27 | \$1,400 | \$1,400 | \$1,350 | Completed |
| Week 5 | Automated Test Suite & Chrome Viewport Checks | 16 | 16 | 15 | \$800 | \$800 | \$750 | Completed |
| Week 6 | Submission Docs (UML, Risk, EVA, COCOMO) & Docker | 14 | 14 | 13 | \$700 | \$700 | \$650 | Completed |
| **Cumulative** | **All Work Packages (End of Week 6)** | **120** | **120** | **117** | **\$6,000** | **\$6,000** | **\$5,850** | **100% Complete** |

---

## 3. Earned Value Metrics & Formulas

Using cumulative Week 6 values ($\text{BAC} = 120\text{ hrs}$, $\text{PV} = 120\text{ hrs}$, $\text{EV} = 120\text{ hrs}$, $\text{AC} = 117\text{ hrs}$):

| Metric | Formula | Value (Hours) | Value (Illustrative \$) | Interpretation |
| --- | --- | --- | --- | --- |
| **Schedule Variance (SV)** | $\text{EV} - \text{PV}$ | $0\text{ hrs}$ | \$0 | On schedule (all planned sprints delivered) |
| **Cost Variance (CV)** | $\text{EV} - \text{AC}$ | $+3\text{ hrs}$ | +\$150 | Slightly under estimated effort budget |
| **Schedule Performance Index (SPI)** | $\text{EV} / \text{PV}$ | `1.00` | `1.00` | 100% planned schedule efficiency |
| **Cost Performance Index (CPI)** | $\text{EV} / \text{AC}$ | `1.026` | `1.026` | ~2.6% more efficient than baseline estimate |
| **Estimate at Completion (EAC)** | $\text{BAC} / \text{CPI}$ | `117 hrs` | \$5,850 | Final effort matches actuals at completion |
| **Variance at Completion (VAC)** | $\text{BAC} - \text{EAC}$ | `+3 hrs` | +\$150 | Net favorable effort variance |

---

## 4. Variance Commentary

- **Week 3 (+2 hrs overrun):** Implementing `BEGIN IMMEDIATE` transactional overlap checks and cascading `maintenance` booking flags required extra validation edge cases, adding 2 hours over the initial estimate.
- **Week 4 & Week 6 (-1 hr each):** Zero-dependency Node built-ins (`node:sqlite`, `node:test`) and clean CSS Grid layout avoided third-party bundler debugging, recovering the Week 3 variance.
