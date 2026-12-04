# Defect Log — VanMate

| Defect ID | Related Test | Summary | Severity | Expected vs. Actual | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| DEF-01 | WT-18 / OBS-03 | `updateRoute()` does not validate chronological stop-time order | Medium | Expected: Rejects out-of-order times. Actual: Saves 08:00 before 07:00. | Open |
| DEF-02 | WT-25 / OBS-04 | `recordPayment()` does not validate method against allowlist | Low | Expected: Rejects unsupported methods. Actual: Accepts any string. | Open |
| DEF-03 | BB-31 / BR-07 | Fee reminder button has no 5-day throttling | Medium | Expected: Max 1 reminder per 5 days. Actual: Sends immediately on every click. | Open |
| DEF-04 | BB-26 / BR-06 | 25% fee reduction for >=7-day advance absences missing | Medium | Expected: 25% reduction in `ledger()`. Actual: Fixed PKR 4,500 charged. | Open |
