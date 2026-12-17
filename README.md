# 🚐 VanMate — Pick-and-Drop Van Manager

**VanMate** is a lightweight, mobile-first web application designed to modernize daily school, college, and university pick-and-drop transport services operated by private van drivers and owners.

Built specifically for the informal transport ecosystem in Pakistan, VanMate replaces handwritten paper notebooks, chaotic WhatsApp groups, driving phone distractions, and end-of-month cash disputes with a single, trustworthy shared digital record.

---

## 📖 Table of Contents

- [The Problem](#-the-problem)
- [The Solution](#-the-solution)
- [Project Structure & Tech Stack](#-project-structure--tech-stack)
- [Getting Started](#-getting-started)
- [Key Features](#-key-features)
- [User Roles & Stakeholders](#-user-roles--stakeholders)
- [Business Rules](#-business-rules)
- [System Architecture & Data Entities](#-system-architecture--data-entities)
- [Non-Functional Benchmarks](#-non-functional-benchmarks)
- [Future Roadmap (Out of Scope for v1.0)](#-future-roadmap-out-of-scope-for-v10)
- [Contributors](#-contributors)

---

## 🎯 The Problem

Thousands of families rely on privately run pick-and-drop vans every day. Currently, operations suffer from critical communication and accountability gaps:

- **Lack of Real-Time Visibility:** Parents don't know if the van has left, whether their child boarded safely, or if the van is delayed.
- **Driving Hazards:** Drivers receive constant phone calls from anxious parents while navigating traffic.
- **Lost Absence Messages:** Last-minute WhatsApp messages get buried in noisy groups, causing drivers to waste time waiting at empty stops.
- **Fee Disputes:** Manual cash collection without receipts leads to monthly arguments over paid amounts and deductions for absent days.
- **Institutional Blindspots:** Schools lack verified records of which private vans carry which students during emergencies.

## 💡 The Solution

Unlike expensive enterprise school-bus fleet software requiring dedicated GPS hardware and back-office staff, **VanMate** is tailored for small, independent van operators using standard Android smartphones. Built with zero heavy external dependencies, it runs directly in mobile browsers to streamline roster management, one-hand trip attendance, advance absence reporting, geofenced active-trip tracking, and transparent fee ledgers.

---

## Live Deployment (GitHub Pages)

- **Live Application URL:** <https://dawood-jibran.github.io/VanMate/>
- **Team Members:** Muhammad Dawood (`25F-3002`), Dawood Khalid (`25F-3060`) — Section BSE-3B, FAST-NUCES

## 📂 Project Structure & Tech Stack

VanMate is built using lightweight, zero-dependency **Vanilla HTML5, CSS3, and JavaScript (ES6+)** with client-side persistence (`localStorage`) for instant offline-first responsiveness on low-cost smartphones.

```text
VanMate/
├── .github/workflows/
│   └── deploy-pages.yml          # GitHub Actions workflow deploying src/ to GitHub Pages
├── src/                          # Web application source (Vanilla HTML/CSS/JS)
│   ├── index.html                # Main entry point & mobile-first viewport shell
│   ├── css/
│   │   └── styles.css            # Responsive mobile-first styling & design tokens
│   └── js/
│       ├── app.js                # Role-based dashboards, trip workflows & business logic
│       └── storage.js            # Client-side state persistence & data seeding
├── docs/                         # Specifications & design assets
│   ├── srs/                      # VanMate SRS (DOCX & PDF)
│   └── prototype/                # Figma prototype archive
├── tests/                        # Software Testing & QA Submission (IEEE 829)
│   ├── 01-test-planning/         # Software Test Plan
│   ├── 02-test-cases/            # Black-box & white-box CSV suites
│   ├── 03-test-execution/        # Execution logs
│   ├── 04-defect-tracking/       # Bug report (DEF-01–DEF-04)
│   ├── 05-coverage/              # V8 structural coverage summary
│   ├── 06-evidence/screenshots/  # UI workflow verification screenshots
│   ├── 07-source-tests/          # Reproducible Node.js test & snapshot scripts
│   ├── 08-reports/               # Formatted testing report (DOCX)
│   └── README.md                 # Testing overview & instructions
├── .gitignore
├── LICENSE
└── README.md
```

---

## 🚀 Getting Started

Because VanMate is built with pure HTML, CSS, and JavaScript, no build tools, Node.js packages, or backend servers are required to run the prototype:

1. **Clone** the repository:
   ```bash
   git clone https://github.com/dawood-jibran/VanMate.git
   cd VanMate
   ```
2. **Launch the application:**
   - **Option A (Direct):** Open `src/index.html` in Chrome, Edge, or any mobile browser.
   - **Option B (Local Server):** Serve `src/` via VS Code Live Server or Python:
     ```bash
     python -m http.server 8000 --directory src
     ```
     Then open `http://localhost:8000` in your browser (or use DevTools mobile view at `360px` width).
3. **Run the automated test suite** (Node.js 18+):
   ```bash
   node tests/07-source-tests/run_tests.mjs
   ```

---

## ✨ Key Features

### 🚌 Van, Route & Roster Management
- Register vans with plate numbers and strict seat capacity limits.
- Create morning and afternoon routes with ordered pickup/drop-off stops and expected arrival times.
- Parents submit seat enrollment requests for their children; drivers review and approve/reject them to prevent unauthorized additions.

### ✅ Daily Trips & One-Hand Attendance
- Generates an automatic daily trip roster excluding students reported absent.
- Large, accessible UI buttons allow drivers to mark students as **Boarded**, **Not Present**, or **Dropped** in $\le 2$ **taps**.
- **Offline Resiliency (`src/js/storage.js`):** Caches attendance actions locally during cellular dead zones and preserves state without data loss.

### 📍 Geofenced Live Tracking & Alerts
- Instant parent-specific notifications upon trip start, child boarding, safe drop-off, and delays.
- Live GPS tracking and ETA updates shared **strictly during active trips** and visible **only to parents of students on that route**.
- Automated **Missing-Child Check** alerts both the driver and parent if a boarded student is not marked dropped by a set threshold time.

### 📅 Structured Absence & Schedule Management
- Parents log single-day, multi-day, or recurring absences before a configured cut-off time (e.g., 9:00 PM the night prior).
- Late submissions are tagged as *"Late Notice"* so drivers are not obligated to delay the route.
- Drivers can broadcast route-wide announcements (holidays, exam timings, breakdowns) and view parent read receipts.

### 💰 Transparent Fee Ledger & Digital Receipts
- Supports full and partial payment logging for **Cash, JazzCash, Easypaisa, and Bank Transfers**.
- Automatically calculates remaining balances, generates digital receipts for parents, and tracks paid/partial/overdue accounts.
- Rate-limited, polite automated payment reminders (maximum once every 5 days).

### 🆘 Safety, Complaints & Reporting
- One-tap **Emergency SOS** button alerts all parents and school administrators during breakdowns or accidents.
- Structured incident/complaint submission and response tracking.
- Exportable monthly attendance, trip history, and fee collection reports in **PDF format**.
- Dual-language support in **English** and **Urdu**.

---

## 👥 User Roles & Stakeholders

| Role | Type | Core Responsibilities |
| :--- | :--- | :--- |
| **Parent / Guardian** | Primary | Registers children, requests van seats, logs absences, tracks active trips, views fee statements/receipts, and submits complaints. |
| **Van Driver / Owner** | Primary | Configures van & routes, approves seats, executes daily trips, marks attendance, logs fee payments, and sends alerts/reports. |
| **School Administrator** | Secondary | Read-only oversight to verify registered vans, audit student-van mappings, and receive critical emergency SOS alerts. |
| **Student / Child** | Beneficiary | Benefits from punctual pickups, verified drop-offs, and protection against missed rides. |

---

## 📜 Business Rules

VanMate enforces core operational rules negotiated to balance parent transparency with driver fairness:

1. **Approval Gate (`BR-01`):** Students are added to an active roster only after explicit driver approval.
2. **Capacity Lock (`BR-02`):** Active enrollments cannot exceed the van's registered seat capacity.
3. **Absence Cut-Off (`BR-03`):** Morning absences must be logged before 9:00 PM the night prior; later entries are flagged as non-binding *Late Notices*.
4. **Geofenced Privacy (`BR-04`):** Location sharing activates only between *Start Trip* and *End Trip* and is isolated to parents of children on that trip.
5. **Immutable Ledger (`BR-05`):** Recorded fee payments cannot be deleted; corrections require an offsetting reversal entry with a mandatory reason.
6. **Absence Deduction Policy:** Short absences ($< 7$ consecutive days) incur the standard fixed monthly fee. Pre-announced long absences ($\ge 7$ consecutive days logged at least 3 days in advance) qualify for a pre-agreed **25% partial reduction**.
7. **Reminder Throttling (`BR-07`):** Overdue fee reminders are sent at most once every 5 calendar days.
8. **Audit Trail (`BR-08`):** All roster, route, and financial modifications are permanently logged.

---

## 🗄️ System Architecture & Data Entities

Managed locally in `src/js/storage.js` and rendered dynamically via `src/js/app.js`:

- **`User`**: `user_id`, `full_name`, `phone_number`, `role`, `password_hash`
- **`Van`**: `van_id`, `license_plate`, `seat_capacity`, `owner_id`, `driver_id`
- **`Route` & `Stop`**: `route_id`, `van_id`, `stop_id`, `stop_name`, `stop_order`, `expected_time`, `coordinates`
- **`Student`**: `student_id`, `full_name`, `grade_class`, `school_name`, `parent_id`, `stop_id`, `status`
- **`Trip` & `TripRecord`**: `trip_id`, `route_id`, `trip_date`, `run_type`, `student_id`, `status` (`Boarded`/`Not Present`/`Dropped`), `timestamp`
- **`Absence`**: `absence_id`, `student_id`, `start_date`, `end_date`, `run_type`, `notice_type`
- **`Fee` & `Payment`**: `fee_id`, `student_id`, `month_year`, `total_due`, `paid_amount`, `payment_method`, `reference_no`
- **`Incident` & `Announcement`**: `id`, `van_id`, `type`, `message`, `status`, `read_by`

---

## 📊 Non-Functional Benchmarks

- **Usability:** $\le 2$ taps to mark student boarding; large touch targets for one-handed operation.
- **Latency:** $95\%$ of trip notifications delivered within $\le 30\text{ seconds}$; GPS refresh interval $\le 15\text{ seconds}$.
- **Battery Optimization:** Continuous trip GPS polling targets $\le 5\%$ battery drain per hour.
- **Security & Privacy:** Passwords hashed via `bcrypt`/`Argon2`, `TLS 1.3` (HTTPS) encryption, strict role-based data isolation, and automatic deletion of historical GPS logs after **30 days**.
- **Availability:** $\ge 99.0\%$ uptime during peak school transport hours (`6:00 AM – 4:00 PM`, Monday–Friday).
- **Compatibility:** Runs smoothly on Android 8.0+ mobile browsers down to `360px` viewport width.

---

## 🚧 Future Roadmap (Out of Scope for v1.0)

- Cloud database backend synchronization (Firebase / PostgreSQL)
- Direct payment gateway integration (automated card/wallet checkout)
- Algorithmic route optimization and live traffic re-routing
- Vehicle fuel, maintenance, and driver payroll tracking
- Dedicated hardware OBD-II / GPS tracker integration
- Native Android & iOS mobile app builds

---

## 👨‍💻 Contributors

Developed as part of **SE1001 — Introduction to Software Engineering / Requirement Engineering (Fall 2026)** at the **National University of Computer & Emerging Sciences (FAST-NUCES)**, Department of Software Engineering.

- **Muhammad Dawood** (`25F-3002`) — *Inception, Elicitation, QFD Analysis, Validation*
- **Dawood Khalid** (`25F-3060`) — *System Elaboration, Use Cases, Modeling, Negotiation, Requirement Management*

---

## 📄 License

This project source code and specification documentation are licensed under the [MIT License](LICENSE).