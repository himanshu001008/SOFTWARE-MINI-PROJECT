# UML Diagrams — PulseLab

**Student:** `[Student Name]` | **Roll Number:** `[Roll Number]` | **Cohort:** `[Cohort]` | **Course:** `[Course / Institution]`

All diagrams below match the implemented PulseLab domain model, REST API routes, and service workflows.

---

## 1. Use Case Diagram

```mermaid
flowchart LR
  Visitor(["Visitor"])
  Student(["Student / Researcher"])
  Tech(["Lab Technician"])

  subgraph PulseLab["PulseLab System"]
    UC1(["Browse & Filter Instruments"])
    UC2(["Inspect Daily Slot Timeline"])
    UC3(["Register / Sign In"])
    UC4(["Reserve Instrument Slot"])
    UC5(["Check-in / Complete / Cancel Booking"])
    UC6(["Report Equipment Fault"])
    UC7(["View Safety Matrix & Analytics"])
    UC8(["Grant / Revoke Safety Tiers"])
    UC9(["Triage Fault & Set Instrument Status"])
    UC10(["Register New Instrument"])
  end

  Visitor --> UC1
  Visitor --> UC2
  Visitor --> UC3

  Student --> UC1
  Student --> UC2
  Student --> UC4
  Student --> UC5
  Student --> UC6
  Student --> UC7

  Tech --> UC4
  Tech --> UC5
  Tech --> UC6
  Tech --> UC7
  Tech --> UC8
  Tech --> UC9
  Tech --> UC10
```

---

## 2. Domain / Class Diagram

```mermaid
classDiagram
  class User {
    +int id
    +string name
    +string email
    +string universityId
    +string role
    +string department
    +string passwordHash
  }

  class Session {
    +string tokenHash
    +int userId
    +string expiresAt
  }

  class Certification {
    +int id
    +int userId
    +string tierCode
    +int grantedBy
    +string status
    +string notes
  }

  class Instrument {
    +int id
    +string code
    +string name
    +string category
    +string labRoom
    +string status
    +string requiredTier
    +int maxSlotMinutes
  }

  class Booking {
    +int id
    +int instrumentId
    +int userId
    +string bookingDate
    +string startTime
    +string endTime
    +string purpose
    +string status
    +string flagNote
    +string cancelReason
  }

  class FaultReport {
    +int id
    +int instrumentId
    +int reportedBy
    +string title
    +string description
    +string severity
    +string status
    +string resolutionNotes
    +int assignedTo
  }

  User "1" --> "0..*" Session : authenticates
  User "1" --> "0..*" Certification : holds
  User "1" --> "0..*" Booking : reserves
  Instrument "1" --> "0..*" Booking : scheduled_for
  Instrument "1" --> "0..*" FaultReport : logs
  User "1" --> "0..*" FaultReport : reports
```

---

## 3. Sequence Diagram — Conflict-Free Reservation with Safety Gate

```mermaid
sequenceDiagram
  actor S as Student
  participant UI as PulseLab SPA
  participant API as HTTP Router (/api/bookings)
  participant BS as bookingService
  participant DB as SQLite (node:sqlite)

  S->>UI: Select date, 30-min slots, enter purpose & submit
  UI->>API: POST /api/bookings (pulselab_session cookie)
  API->>DB: Validate session token_hash & load user
  API->>BS: createBooking(db, user, payload)
  BS->>BS: Validate date >= today, 08:00-20:00, 30-min grid
  BS->>DB: SELECT instrument WHERE id = instrumentId
  alt Instrument not operational
    BS-->>UI: 409 INSTRUMENT_UNAVAILABLE
  else Missing required safety tier
    BS->>DB: SELECT certification (user_id, required_tier, active)
    BS-->>UI: 403 CERTIFICATION_REQUIRED
  else Eligible
    BS->>DB: BEGIN IMMEDIATE
    BS->>DB: Check overlapping confirmed/checked_in slots
    alt Overlap found
      BS->>DB: ROLLBACK
      BS-->>UI: 409 SLOT_CONFLICT
    else Slot free
      BS->>DB: INSERT INTO bookings (...)
      BS->>DB: COMMIT
      BS-->>UI: 201 Created (booking JSON)
    end
  end
```

---

## 4. Activity Diagram — Fault Reporting & Maintenance Triage

```mermaid
flowchart TD
  A([Start: Anomaly Observed]) --> B[User opens Report Fault modal]
  B --> C[Select instrument, severity, title, description]
  C --> D[POST /api/faults creates 'open' ticket]
  D --> E[Technician inspects Faults tab]
  E --> F{Requires bench downtime?}
  F -- Yes --> G[Update ticket 'in_progress' + Instrument 'maintenance']
  G --> H[System flags upcoming confirmed bookings]
  H --> I[Repair / Recalibration performed]
  I --> J[Update ticket 'resolved' + Instrument 'operational']
  J --> K[System clears maintenance flags on upcoming bookings]
  F -- No --> L[Record resolution notes & mark 'resolved']
  K --> M([End])
  L --> M
```
