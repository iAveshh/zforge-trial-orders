# End to end: issue-32 (PR 73)

App checked at http://127.0.0.1:3000 with the `api` and `browser` uses. No returns are recorded in the running app, so only the empty state was exercised end to end. Rows with data were checked by the trusted test run (see below).

## Checks sent to the app

1. `GET /reports/returns`: HTTP 200, `<h1>Returns report</h1>`, headers Code, Name, Unopened, Damaged, Refunds, empty tbody. Pass. Criteria 1, 6.
   - Screenshot: `review-e2e-1.png` (page renders the headers and no rows; the nav shows Returns report after Stock report).
2. `GET /reports/stock`: HTTP 200; its nav contains `Stock report` followed by `Returns report`. Pass. Criterion 7.

## Checked without the running app (trusted test run)

`zforge-evidence/issue-32/test-output.txt` (exit 0): all 15 tests in `test/returns-report.test.ts` passed, including the rows with data, the pricing (1199 and 799 cents), the ordering, the navigation link on `/`, `/products` and an unknown page, and the no-write guard. These cover criteria 2, 3, 4, 5 and 8 with data, which the running app does not hold.

## Counts

Passed: 2. Failed: 0.
