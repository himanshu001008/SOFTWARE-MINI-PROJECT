# Demo Walkthrough Script — PulseLab

**Student:** `[Student Name]` | **Roll Number:** `[Roll Number]` | **Cohort:** `[Cohort]` | **Course:** `[Course / Institution]`  
**Target Duration:** 3–4 minutes

---

## Pre-Demo Setup
1. Start the server locally (`npm start` inside `PulseLab/`).
2. Open `http://127.0.0.1:3000` in Chrome at desktop width (`1440px`), ready to resize to mobile (`390px`) at the end.

---

## Step-by-Step Walkthrough

### Scene 1: Public Instrument Grid & Filtering (0:00 – 0:45)
- **Show:** The **Shared Lab & Instrument Grid** KPI strip (6/8 operational, 2 maintenance/offline) and 8 instrument cards.
- **Action:** Type `OSC` in the search box and click the `Fabrication` category pill, then reset to `All Categories`.
- **Narration:** *"PulseLab lets students and researchers see live instrument readiness across five campus labs before walking into a room."*

### Scene 2: Safety Certification Gate & Conflict-Free Booking (0:45 – 1:45)
- **Action:** Click **Sign In / Register**, click **Demo Student (Priya Nair)**, and sign in.
- **Action:** Click **Schedule** on `BIO-SPEC-01` (requires `tier-4-bio`). Point out the amber notice explaining she lacks Tier 4 clearance and cannot reserve hazardous wet-lab equipment.
- **Action:** Close modal and click **Schedule** on `ECE-OSC-01` (requires `tier-2-electronics`, verified on Priya's account).
- **Action:** Pick tomorrow's date, click two open 30-minute timeline blocks (`15:00` and `15:30`), enter a purpose, and click **Confirm Reservation**.
- **Narration:** *"Reservations check operating hours, duration limits, active safety certifications, and overlapping slots atomically inside SQLite."*

### Scene 3: Booking Lifecycle & Maintenance Flags (1:45 – 2:25)
- **Action:** Open the **Bookings** tab. Show the newly confirmed reservation, **Check In**, and **Cancel** buttons.
- **Action:** Open the **Faults** tab and click **+ Report Fault** to show how a student logs an anomaly against an instrument.

### Scene 4: Technician Operations Console & Triage (2:25 – 3:15)
- **Action:** Sign out and sign in with **Demo Lab Technician (Vikram Sen)**.
- **Action:** Open **Faults**, click **Triage Ticket** on an open ticket, and show how technicians can update ticket status and set instrument status simultaneously.
- **Action:** Open **Lab Console** to display the category/instrument utilization charts, the Student Safety Certification Roster (**Grant / Revoke** modal), and **Instrument Status Controls**.

### Scene 5: Mobile Responsiveness & Wrap-Up (3:15 – 3:35)
- **Action:** Resize browser viewport (or open DevTools device toolbar at `390x844`), tap the hamburger menu, and show the single-column card layout with zero horizontal overflow.
- **Closing:** *"PulseLab runs on zero-dependency Node.js with SQLite, automated tests, and Docker/Render deployment support."*
