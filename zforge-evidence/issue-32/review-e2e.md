# End to end review, issue-32 (PR 73)

The app ran at http://127.0.0.1:3000. Only the `api` and `browser` uses were exercised.

| # | Check | Result | Evidence |
|---|-------|--------|----------|
| 1 | GET /reports/returns answers 200 with the heading `Returns report` (criterion 1) | pass | HTTP 200, `<h1>Returns report</h1>`, five headers in the table |
| 2 | The returns report page renders with no returns (criteria 6) | pass | review-e2e-1.png: headings Code, Name, Unopened, Damaged, Refunds; no rows |
| 3 | GET /reports/stock shows the nav with Stock report followed by Returns report (criterion 7) | pass | nav markup in the response of /reports/stock and /reports/returns |

Not exercised live:
- Criteria 2 to 5 and 8 with data. The running app has no returns, and I did not write data to it. These criteria rest on the trusted test run (`test/returns-report.test.ts`, passed) and on reading the code (`src/reports/store.ts`, `src/reports/routes.ts`).
- Criterion 7 on every page: checked on /reports/stock and /reports/returns live, and on /, /products and /no-such-page by the trusted test.

Counts: 3 passed, 0 failed.
