# VanMate v2 — System Architecture & Database Design

## 1. High-Level Architecture

VanMate v2 uses a decoupled three-layer web architecture housed under `app/`:

- **Presentation Layer (`app/client/`)**: Single-page React 19 application bundled with Vite. Manages role-specific portals (Parent, Driver, Van Owner, Transport Admin), light/dark theming, SVG route tracking, printable receipts, and analytics charts.
- **Application Layer (`app/server/`)**: Node.js + Express REST API (`server/src/app.js`) enforcing authentication (`Bearer` HMAC-SHA256 tokens) and role-based access control (`requireRole`). In production, Express also serves the compiled static frontend from `app/client/dist/`.
- **Persistence Layer (`app/server/src/db.js`)**: Embedded SQLite database powered by Node's built-in `node:sqlite` (`DatabaseSync`) stored at `app/server/data/vanmate.db`.

---

## 2. Database Schema (SQLite)

| Table | Purpose |
| :--- | :--- |
| `users` | Registered accounts (`parent`, `driver`, `owner`, `admin`) with `scrypt` salted password hashes |
| `children` | Student profiles linked to parent users |
| `vans` | Registered vehicles, capacity, base occupancy, monthly fee, assigned driver/owner |
| `van_stops` | Ordered pickup/drop-off stops with scheduled times and coordinates |
| `seats` | Seat requests and assignments (`Pending`, `Approved`, `Rejected`) |
| `absences` | Student absence notices with cutoff status (`Confirmed`, `Late notice`) |
| `trips` | Active and completed Morning/Afternoon runs, delay metadata, and stop index |
| `trip_roster` | Per-student attendance status (`Waiting`, `Boarded`, `Dropped`, `Not present`) |
| `payments` | Monthly fee transactions with unique receipt numbers (`VM-Rxxxx`) |
| `alerts` & `alert_recipients` | Role/parent-targeted notifications and read tracking |
| `reports` | Service complaints, safety incidents, and SOS emergency reports |
| `audit_logs` | Timestamped audit trail of operational changes |

---

## 3. Domain Rules

- **Afternoon Run Reversal**: Afternoon trips automatically reverse the van's morning stop sequence (`helpers.js: afternoonStops`).
- **Absence Cutoffs**: Morning absences submitted after `07:00` (or while a trip is active) and Afternoon absences after `12:00` are marked `Late notice`; earlier notices are `Confirmed` and automatically excluded from the driver's pickup roster.
- **Capacity Guard**: Seat approvals and route capacity edits verify that `base_occupied + approved_seats <= capacity`.
- **SOS Emergency Workflow**: Driver SOS triggers a 5-second cancellable countdown modal, logs an `Emergency` report, records an audit entry, and alerts linked parents, the Van Owner, and the Transport Admin.
