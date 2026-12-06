# Software Test Plan — VanMate

- **Document ID:** `STP-VANMATE-2026-V1`
- **Project:** VanMate Web Application
- **Date:** 4 December 2026
- **Status:** Executed

## 1. Purpose
Define the scope, methodology, pass/fail criteria, and deliverables for black-box and white-box testing of VanMate in accordance with Sommerville (10th ed., Ch. 8) and IEEE 829.

## 2. Test Items & Scope
- **In Scope:** Authentication, registration, child profiles, van search, seat requests/approvals, route/capacity updates, trips, online/offline attendance, absences, fees/receipts, reports, SOS alerts, and audit logging across `app.js` and `storage.js`.
- **Out of Scope:** Server-side authorization, live payment gateway settlement, hardware GPS integration, and load/penetration testing.

## 3. Testing Approach
- **Black-Box Testing:** Equivalence partitioning, boundary value analysis, and end-to-end role workflows (Parent, Driver, Van Owner, School Admin).
- **White-Box Testing:** Direct function-level path testing of 10 core functions (`signIn`, `register`, `submitSeat`, `submitAbsence`, `updateRoute`, `startTrip`, `recordPayment`, `recordAttendance`, `syncAttendance`, `showSos`) with V8 precise coverage.

## 4. Pass / Fail & Exit Criteria
- **Test Case Pass:** Observed UI/state outcome matches expected specification.
- **Exit Criteria:** 100% of planned test cases executed, V8 coverage >= 80%, all specification gaps logged with severity and reproduction steps.
