# End to end: issue-92 (round 3)

## What was run

- `review http GET /health`: 200, `{"status":"ok","database":"ok","invoiceService":"ok"}`. The app is up.
- `review http GET /orders`: 303 to `/sign-in`. No session was sent.

## Why the signed-in checks did not run

`zforge-work/e2e/app.log` shows the review sign-in failed: `POST /api/sign-in answered 401 wrong_credentials` and "No try-out sessions: sign in is not possible in this run." No Cookie header was available, so no criterion was checked against a signed-in row, the staff list, the customer list, the order page, the customer-detail table or the CSV in the running app. I did not try other credentials.

## Criterion by criterion

Each verdict rests on the code I read and on zforge's trusted test run (`zforge-evidence/issue-92/test-output.txt`, 1409 tests passed). None is a live pass.

1. Placed order before today shows Overdue: not run live. Trusted test passed. Code at `pages.ts:112` and `pages.ts:21`. Pass by test.
2. Placed order on or after today has no Overdue: not run live. Trusted tests passed. Pass by test.
3. Draft never marked: not run live. Trusted tests passed. The status check at `pages.ts:21`. Pass by test.
4. Shipped order never marked: not run live. Trusted test passed. Pass by test.
5. Cancelled order never marked: not run live. Trusted test passed. Pass by test.
6. Staff and customer lists match: not run live. One row template and one route serve both. Trusted test passed. Pass by test.
7. Order page, customer table and CSV unchanged: not run live. The diff does not touch them. Trusted test passed. Pass by test.
8. Tests and build pass: `test-output.txt` shows 98 files and 1409 tests passed, and `npm run build` exit 0. Pass.

Evidence files: none. No screenshot was taken, since the only pages reachable without a session are the sign-in redirect and the health check.
