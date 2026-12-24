# End to end review: issue-11 (PR 21)

App: http://127.0.0.1:3000 (started by zforge; the app log shows the invoice service on 3100 and the order desk on 3000).

## Requests sent

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | `review http GET /health` | pass: HTTP 200, `{"status":"ok","database":"ok","invoiceService":"ok"}` | response above |
| 6 | Same response, key check | pass: exactly the keys `status`, `database`, `invoiceService`, no error text | same response |
| 1, 6 | `review screenshot /health 1` | pass: page shows the same JSON | review-e2e-1.png |

## Not exercised live

- Criteria 2, 3, 4, 5 need the database or the invoice service stopped. The running app cannot be stopped from this review, so these were checked by reading `src/app.ts` and `test/health.test.ts` and by the trusted test run in `zforge-evidence/issue-11/test-output.txt`: "answers 503 when the database query fails", "answers 503 when the invoice service is stopped", "answers 503 within 3 seconds when the invoice service never answers", "answers 503 within 3 seconds when the database query never answers" all passed.
- Criterion 7 (query object) is checked by the recording fake pool test and by reading the code. Criterion 8 is checked by the docs diff and the trusted test run.

## Totals

- Passed: 3 (two API checks and one screenshot)
- Failed: 0
