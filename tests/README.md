# VanMate — Software Testing & QA Submission

**Project:** VanMate Pick-and-Drop Van Manager (`src/index.html`, `src/css/styles.css`, `src/js/app.js`, `src/js/storage.js`)  
**Team:** Muhammad Dawood (`25F-3002`), Dawood Khalid (`25F-3060`) — Section BSE-3B, FAST-NUCES  
**Standard:** Ian Sommerville, *Software Engineering* (10th ed., Chapter 8) & IEEE 829 Test Plan  

## Summary Results
- **Black-Box Tests:** 45 / 45 PASS (100%)
- **White-Box Tests:** 40 / 40 PASS (100%)
- **Live External Browser:** 3 / 3 end-to-end role workflows PASS (`https://dawood-jibran.github.io/VanMate/`)
- **Measured V8 Coverage:** 85.0% statements (1,842/2,166 lines), 80.8% decision blocks (472/584), 98.5% functions (66/67)
- **Logged Defects:** 4 specification-vs-implementation gaps (`DEF-01`–`DEF-04`)

## Directory Structure
- `01-test-planning/` — Formal IEEE 829 Test Plan (`Software_Test_Plan.md`)
- `02-test-cases/` — Executed Black-Box & White-Box test suites (`*.csv`)
- `03-test-execution/` — Automated execution log (`Test_Execution_Log.json`)
- `04-defect-tracking/` — Defect report (`Bug_Report.md`)
- `05-coverage/` — V8 structural coverage summary (`coverage-summary.json`)
- `06-evidence/screenshots/` — 10 UI & workflow verification screenshots (`*.png`)
- `07-source-tests/` — Reproducible Node.js test & snapshot scripts (`*.mjs`)
- `08-reports/` — Final formatted Word report (`VanMate_Testing_Report.docx`)

## Running the Automated Suite

```bash
node tests/07-source-tests/run_tests.mjs
node tests/07-source-tests/capture_ui_snapshots.mjs
```
