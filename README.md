# VanMate — Pick-and-Drop Van Manager

A zero-dependency web application for managing Faisalabad-to-FAST-NUCES Chiniot-Faisalabad pick-and-drop van services, built as a Software Engineering (**SE1001, Fall 2026**) course project.

[License: MIT](https://www.google.com/search?q=LICENSE)
[](#tech-stack)
[](#releases)

**Live Demo:** [dawood-jibran.github.io/VanMate](https://dawood-jibran.github.io/VanMate/)  

## Overview

VanMate replaces manual spreadsheet and group-chat coordination for university pick-and-drop transport with a mobile-first, role-based web interface. Both **V1** and **V1.5** run entirely in the browser using `localStorage` for persistence, offline caching, and sample data seeding—with no backend server or build step required.

### What's New in Version 1.5
- **Redesigned Blue & Obsidian UI:** Updated visual identity (`#2554ff` primary blue and `#111318` obsidian surface with Manrope typography) titled *VanMate — School Transport*.
- **Welcome & Auth Flow:** Dedicated landing/welcome screen, tabbed sign-in/auth card shell, and QR-ready container styling.
- **Improved Responsive Layout:** Sticky sidebar drawer on desktop that collapses into a mobile menu toggle below `780px`, plus refreshed hero clock, route timeline nodes, and print styles.

### Core Highlights
- **Role-Based Dashboards:** Dedicated workflows supporting four role boundaries (including Student/Parent, Driver, and Van Owner views).
- **Trip & Transport Workflows:** Manage routes, trips, and day-to-day pick-and-drop coordination in one place.
- **Client-Side Persistence:** Browser `localStorage` state management, offline caching, and automatic sample data seeding via `js/storage.js`.
- **Responsive Design:** Mobile-first layout designed to work smoothly across phones, tablets, and desktops.

## Repository Structure

```text
VanMate/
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
│   ├── VanMate V1.zip
│   ├── index.html
│   └── styles.css
├── VanMate V1.5/
│   ├── js/
│   │   ├── app.js
│   │   └── storage.js
│   ├── VanMate - V1.5.zip
│   ├── index.html
│   └── styles.css
├── LICENSE
└── README.md
```

| Path | Description |
| :--- | :--- |
| `VanMate V1/` | Original Version 1 web app (`index.html`, `styles.css`, `js/app.js`, `js/storage.js`, `VanMate V1.zip`) |
| `VanMate V1.5/` | Updated Version 1.5 web app with redesigned blue/obsidian UI (`index.html`, `styles.css`, `js/app.js`, `js/storage.js`, `VanMate - V1.5.zip`) |
| `Documentation/SRS Document/` | Software Requirements Specification (`.docx` and `.pdf`) |
| `Documentation/V1 Testing/` | V1 QA test plan, test cases, defect log, coverage reports, screenshots, and final report |
| `Prototype/VanMate-V1-FIgma-Prototype.fig.zip` | Figma prototype archive for Version 1 |

## Tech Stack

- **Markup & Styling:** HTML5, CSS3 (responsive mobile-first design)
- **Logic:** Vanilla JavaScript (ES6+)
- **Storage:** Browser `localStorage`
- **Design & Prototyping:** Figma

No package manager, bundler, or external runtime dependencies are required.

## Getting Started

### Option 1: Download a Release Archive
1. Go to the **Releases** section of this repository.
2. Download **`VanMate - V1.5.zip`** for the latest UI (or **`VanMate V1.zip`** for the original Version 1).
3. Extract the archive and open `index.html` in any modern web browser.

### Option 2: Clone the Repository
```bash
git clone https://github.com/dawood-jibran/VanMate.git
cd VanMate/"VanMate V1.5"   # or: cd VanMate/"VanMate V1"
```
Open `index.html` directly in your browser (or serve the folder with a local static server such as VS Code Live Server).

## Testing & Quality Assurance (Version 1)

Full QA documentation for Version 1 is available in [Documentation/V1 Testing/](https://www.google.com/search?q=Documentation%2FV1%2520Testing%2F):

- **Black-Box Testing:** 45 test cases (`BB-01`–`BB-45`)
- **White-Box Testing:** 40 unit/logic tests (`WT-01`–`WT-40`)
- **V8 Code Coverage:** 85.0% statements, 80.8% decision blocks, 98.5% functions
- **Defect Tracking:** 4 SRS-vs-code discrepancies documented (`DEF-01`–`DEF-04`)
- **UI Evidence:** 10 workflow screenshots inside `Documentation/V1 Testing/6. Evidence/screenshots/`
- **Summary Report:** [VanMate-V1 Testing Report.docx](https://www.google.com/search?q=Documentation%2FV1%2520Testing%2FVanMate-V1%2520Testing%2520Report.docx)

## Releases

- **`v1.5.0`** — Redesigned *VanMate — School Transport* web app (`VanMate V1.5/`) featuring the blue/obsidian theme, welcome screen, tabbed auth shell, collapsible sidebar drawer, and updated route timeline.
- **`v1.0.0`** — Initial standalone Version 1 web app release (`VanMate V1/`), paired with SRS documentation, QA testing submission, and Figma prototype archive.

## Future Roadmap (Out of Scope for v1.x)

- Backend API and cloud database integration for multi-device synchronization
- Real-time GPS live tracking for active routes
- Automated push/SMS notifications for parents and students

## Team

Developed for **SE1001 — Software Engineering (Fall 2026)** at the National University of Computer and Emerging Sciences (**FAST-NUCES**), Chiniot-Faisalabad Campus.

| Name | Roll Number | Section |
| :--- | :--- | :--- |
| **Muhammad Dawood** | `25F-3002` | BSE-3B |
| **Dawood Khalid** | `25F-3060` | BSE-3B |

## License

This project is licensed under the **MIT License** — see the [LICENSE](https://www.google.com/search?q=LICENSE) file for details.