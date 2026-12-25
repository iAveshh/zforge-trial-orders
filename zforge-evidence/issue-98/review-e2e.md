# End to end review, issue-98 (round 5)

App: http://127.0.0.1:3000 (ready at /health).

## What was exercised

- `GET /health` (review http): 200, `{"status":"ok","database":"ok","invoiceService":"ok"}`. The app is up.
- `GET /api/orders` with no session (review http): 401 `sign_in_required`. Unauthenticated access is refused.

## Why the signed-in checks did not run

`zforge-work/e2e/app.log` shows that the sign-in of the review sessions failed in this run: `POST /api/sign-in answered 401: wrong_credentials`, then "No try-out sessions: sign in is not possible in this run." No Cookie header was available, so no request could be sent as staff or as a customer. No screenshot was taken, since every page that shows the change needs a session.

## Criteria: checked from the code and the trusted test run

These are not live end to end passes. Each verdict rests on the code read in `zforge-work/changed-files.txt` and on the trusted run in `zforge-evidence/issue-98/test-output.txt` (1380 tests passed, exit 0). The named tests exist in `test/orders.test.ts`, `test/order-page-source.test.ts` and `test/order-source-migration.test.ts`.

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | POST /api/orders keeps phone, email or web | pass (tests and code) | `keeps the source %s that the API call names` |
| 2 | Absent or null source gives phone | pass (tests and code) | `is phone when the API call leaves it out or sends null` |
| 3 | Refused values give 400 invalid_input, no order | pass (tests and code) | `refuses %s as a source, with 400 and no order` |
| 4 | Form select and form post | pass (tests and code) | three tests in `test/order-page-source.test.ts` |
| 5 | Source on the create, add-line and list answers (GET /api/orders/:id not built, owner decision f-3) | pass (tests and code) | `carries the source on the answer of the add-line call and in the list` |
| 6 | Order page shows the source to staff and the owning customer | pass (tests and code) | `shows the source to staff and to the customer of the order...` |
| 7 | Existing order reads phone after migration 020 | pass (test) | `gives an existing order the source phone...` |

The e2e counts are 0 passed and 0 failed, because no criterion was checked against the running app.
