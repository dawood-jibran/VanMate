# VanMate — Software Testing & QA Submission

**Project:** VanMate Pick-and-Drop Van Manager (`index.html`, `styles.css`, `js/app.js`, `js/storage.js`)  
**Team:** Muhammad Dawood (`25F-3002`), Dawood Khalid (`25F-3060`) — Section BSE-3B, FAST-NUCES  
**Standard:** Ian Sommerville, *Software Engineering* (10th ed., Chapter 8) & IEEE 829 Test Plan  

## Summary Results
- **Black-Box Tests:** 45 / 45 PASS (100%)
- **White-Box Tests:** 40 / 40 PASS (100%)
- **Live External Browser:** 3 / 3 end-to-end role workflows PASS (`https://dawood-jibran.github.io/VanMate/`)
- **Measured V8 Coverage:** 85.0% statements (1,842/2,166 lines), 80.8% decision blocks (472/584), 98.5% functions (66/67)
- **Logged Defects:** 4 specification-vs-implementation gaps (`DEF-01`–`DEF-04`)

## Directory Structure
- `01_Test_Planning/` — Formal IEEE 829 Test Plan (`Software_Test_Plan.md`)
- `02_Test_Cases/` — Executed Black-Box & White-Box test suites (`*.csv`)
- `03_Test_Execution/` — Automated execution log (`Test_Execution_Log.json`)
- `04_Defect_Tracking/` — Defect report (`Bug_Report.md`)
- `05_Coverage/` — V8 structural coverage summary (`coverage-summary.json`)
- `06_Evidence/screenshots/` — 10 UI & workflow verification screenshots (`*.png`)
- `07_Source_Tests/` — Reproducible Node.js test & snapshot scripts (`*.mjs`)
- `08_Reports/` — Final formatted Word report (`VanMate_Testing_Report.docx`)
