# VanMate — Smart Campus & School Transport Manager

A web-based transport management platform for coordinating pick-and-drop van services (Faisalabad to FAST-NUCES Chiniot-Faisalabad), built as a Software Engineering (**SE1001, Fall 2026**) course project.

[License: MIT](https://www.google.com/search?q=LICENSE)

## Overview

VanMate replaces manual notebooks, spreadsheets, and WhatsApp groups with a unified, role-based platform for transport coordination. This repository preserves all three major iterations of the project:

- **VanMate V2 (`VanMate V2/`):** Full-stack **React 19 + Vite 6 + Express 4 + SQLite** platform with four dedicated role portals (**Parent**, **Driver**, **Van Owner**, and **Transport Admin**), authentication, REST API, live route tracking, fee receipts, analytics, and an SOS emergency workflow.
- **VanMate V1.5 (`VanMate V1.5/`):** Static, browser-only UI redesign (*VanMate — School Transport*) with a blue/obsidian visual theme (`#2554ff` / `#111318`), welcome & tabbed auth shell, and collapsible sidebar drawer.
- **VanMate V1 (`VanMate V1/`):** Original zero-dependency HTML/CSS/JS prototype running on browser `localStorage`, paired with the SRS document, QA testing suite, and Figma prototype.

## What's New in Version 2.0

- **Three-Layer Full-Stack Architecture:** React 19 SPA (`app/client/`), Node.js + Express 4 REST API (`app/server/`), and embedded SQLite (`node:sqlite` / `DatabaseSync`) with automatic schema creation and demo data seeding.
- **Authentication & Role-Based Access:** Salted `scrypt` password hashing, `Bearer` HMAC-SHA256 tokens, `requireRole` middleware, and seeded demo accounts across all four roles (`parent`, `driver`, `owner`, `admin`).
- **Fleet, Routes & Seat Management:** Register and edit vans with ordered stops, assign drivers, process seat requests (`Pending`, `Approved`, `Rejected`), and enforce capacity guards (`base_occupied + approved_seats <= capacity`).
- **Trips, Attendance & Afternoon Reversal:** Start and complete Morning/Afternoon runs (afternoon runs automatically reverse the morning stop order), mark student attendance (`Waiting`, `Boarded`, `Dropped`, `Not present`), bulk drop-off, advance live stops, and broadcast delay notices.
- **Absence Cutoff Rules:** Morning notices after `07:00` and Afternoon notices after `12:00` (or while a trip is active) are flagged `Late notice`; earlier `Confirmed` absences are automatically excluded from the driver's pickup roster.
- **SOS Emergency Workflow:** 5-second cancellable driver SOS countdown that logs an `Emergency` report, writes an audit entry, and alerts linked parents, the Van Owner, and the Transport Admin.
- **Fees, Alerts, Reports & Analytics:** Record monthly payments with unique `VM-Rxxxx` printable receipts, send fee reminders and announcements, review complaints/safety incidents, inspect timestamped audit logs, and view financial/attendance analytics.
- **UI & Theming:** Light/dark mode toggle, SVG route tracking, analytics charts, and Manrope typography.

## Repository Structure

```text
vanmate-transport-manager/
├── Documentation/
│   ├── SRS Document/
│   │   ├── VanMate SRS.docx
│   │   └── VanMate SRS.pdf
│   └── V1 Testing/
│       ├── 1. Test Planning/
│       ├── 2. Test Cases/
│       ├── 3. Test Execution/
│       ├── 4. Defect Tracking/
│       ├── 5. Coverage/
│       ├── 6. Evidence/screenshots/
│       ├── 7. Source Tests/
│       ├── README.md
│       └── VanMate-V1 Testing Report.docx
├── Prototype/
│   └── VanMate-V1-FIgma-Prototype.fig.zip
├── VanMate V1/
│   ├── js/
│   │   ├── app.js
│   │   └── storage.js
│   ├── index.html
│   └── styles.css
├── VanMate V1.5/
│   ├── js/
│   │   ├── app.js
│   │   └── storage.js
│   ├── index.html
│   └── styles.css
├── VanMate V2/
│   ├── Docs/
│   │   ├── API-REFERENCE.md
│   │   └── SYSTEM-ARCHITECTURE.md
│   ├── app/
│   │   ├── client/          # React 19 + Vite 6 frontend
│   │   └── server/          # Express 4 + SQLite backend & API tests
│   └── package.json
├── .gitignore
├── LICENSE
└── README.md
```

| Path | Description |
| :--- | :--- |
| `VanMate V2/` | Full-stack React + Express + SQLite platform (`app/client/`, `app/server/`, `Docs/`, `package.json`) |
| `VanMate V1.5/` | Static UI redesign (*VanMate — School Transport*, blue/obsidian theme, `localStorage`) |
| `VanMate V1/` | Original standalone browser prototype (`localStorage`) |
| `Documentation/SRS Document/` | Software Requirements Specification (`.docx` and `.pdf`) |
| `Documentation/V1 Testing/` | V1 QA test plan, test cases, defect log, coverage reports, screenshots, and final report |
| `Prototype/VanMate-V1-FIgma-Prototype.fig.zip` | Figma prototype archive for Version 1 |
| `.gitignore` | Ignores build artifacts, dependencies, local database files, and environment files |

*Note: Release `.zip` archives are attached on the [Releases](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fdawood-jibran%2Fvanmate-transport-manager%2Freleases) page rather than stored inside `main`.*

## Tech Stack

| Version | Frontend | Backend & Storage | Tools & Design |
| :--- | :--- | :--- | :--- |
| **V2** | React 19, Vite 6, Lucide React, CSS3 | Node.js, Express 4, SQLite (`node:sqlite`), HMAC-SHA256 / `scrypt` | Node test runner (`node --test`) |
| **V1 / V1.5** | HTML5, CSS3, Vanilla JavaScript (ES6+) | Browser `localStorage` (no backend or build step) | Figma (V1 prototype) |

## Getting Started

### Running VanMate V2 (Full-Stack)

1. **Clone the repository** (or download `VanMate.-.V2.zip` from [Releases](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fdawood-jibran%2Fvanmate-transport-manager%2Freleases)):
   ```bash
   git clone https://github.com/dawood-jibran/vanmate-transport-manager.git
   cd vanmate-transport-manager/"VanMate V2"
   ```
2. **Install dependencies, build the frontend, and start the server:**
   ```bash
   npm run install:all
   npm run build
   npm start
   ```
3. **Development mode** (run in two terminals):
   ```bash
   npm run dev:server
   npm run dev:client
   ```
4. **Run the API test suite:**
   ```bash
   npm run test:api
   ```

The SQLite database (`app/server/data/vanmate.db`) is created and seeded automatically on first launch. See [VanMate V2/Docs/API-REFERENCE.md](https://www.google.com/search?q=VanMate%2520V2%2FDocs%2FAPI-REFERENCE.md) and [VanMate V2/Docs/SYSTEM-ARCHITECTURE.md](https://www.google.com/search?q=VanMate%2520V2%2FDocs%2FSYSTEM-ARCHITECTURE.md) for full details.

> **Hosting note:** Because V2 includes a Node.js + SQLite backend, it runs locally or on a Node host (e.g., Render/Railway) rather than GitHub Pages.

### Running VanMate V1 or V1.5 (Static)

Download `VanMate.-.V1.5.zip` or `VanMate.V1.zip` from [Releases](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fdawood-jibran%2Fvanmate-transport-manager%2Freleases) (or navigate to `VanMate V1.5/` / `VanMate V1/` after cloning) and open `index.html` directly in any modern browser.

## Testing & Quality Assurance (Version 1)

Full QA documentation for Version 1 is available in [Documentation/V1 Testing/](https://www.google.com/search?q=Documentation%2FV1%2520Testing%2F):

- **Black-Box Testing:** 45 test cases (`BB-01`–`BB-45`)
- **White-Box Testing:** 40 unit/logic tests (`WT-01`–`WT-40`)
- **V8 Code Coverage:** 85.0% statements, 80.8% decision blocks, 98.5% functions
- **Defect Tracking:** 4 SRS-vs-code discrepancies documented (`DEF-01`–`DEF-04`)
- **UI Evidence:** 10 workflow screenshots inside `Documentation/V1 Testing/6. Evidence/screenshots/`
- **Summary Report:** [VanMate-V1 Testing Report.docx](https://www.google.com/search?q=Documentation%2FV1%2520Testing%2FVanMate-V1%2520Testing%2520Report.docx)

For Version 2, automated REST API tests are located in `VanMate V2/app/server/test/api.test.js` and run via `npm run test:api`.

## Releases

- **[v2.0.0](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fdawood-jibran%2Fvanmate-transport-manager%2Freleases%2Ftag%2Fv2.0.0)** *(Latest)* — Full-stack *Smart Campus & School Transport* platform (`VanMate V2/`) built with React 19, Vite, Express, and SQLite.
- **[v1.5.0](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fdawood-jibran%2Fvanmate-transport-manager%2Freleases%2Ftag%2Fv1.5.0)** — Redesigned *VanMate — School Transport* static web app (`VanMate V1.5/`) with blue/obsidian theme and responsive sidebar drawer.
- **[v1.0.0](https://www.google.com/search?q=https%3A%2F%2Fgithub.com%2Fdawood-jibran%2Fvanmate-transport-manager%2Freleases%2Ftag%2Fv1.0.0)** — Initial standalone static prototype (`VanMate V1/`), SRS document, QA testing submission, and Figma prototype archive.

## Future Roadmap

- Cloud deployment and managed database hosting for V2
- Live device GPS streaming (replacing simulated stop progression)
- Automated push/SMS notifications for parents and students

## Team

Developed for **SE1001 — Software Engineering (Fall 2026)** at the National University of Computer and Emerging Sciences (**FAST-NUCES**), Chiniot-Faisalabad Campus.

| Name | Roll Number | Section |
| :--- | :--- | :--- |
| **Muhammad Dawood** | `25F-3002` | BSE-3B |
| **Dawood Khalid** | `25F-3060` | BSE-3B |

## License

This project is licensed under the **MIT License** — see the [LICENSE](https://www.google.com/search?q=LICENSE) file for details.