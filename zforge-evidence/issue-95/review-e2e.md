# End to end review: issue-95 (PR 126), round 3

App: http://127.0.0.1:3000 (started by zforge; `/health` answers 200).

## Live requests sent

1. `GET /health`: 200, `{"status":"ok","database":"ok","invoiceService":"ok"}`. Pass: the app is up.
2. `GET /orders` with no session: 303 to `/sign-in`. Pass: the page is behind sign-in, as expected.
3. `GET /api/orders` with no session: 401 `sign_in_required`. Pass: the API is behind sign-in, as expected.

No screenshot was taken: the page is behind sign-in, and the sign-in page is not part of the change.

## Why the signed-in checks did not run

The review sign-in failed in this run: `zforge-work/e2e/app.log` shows `POST /api/sign-in answered 401 wrong_credentials` and then 'No try-out sessions: sign in is not possible in this run.' So no session cookie exists, and the criteria that need a staff or customer view could not be sent to the running app.

## Criterion by criterion

The verdicts rest on the trusted test run (`zforge-evidence/issue-95/test-output.txt`, which starts the app and sends HTTP requests to it) and on reading the code. None of the live signed-in requests above were sent.

1. Line above the table, after the link paragraph: pass by test and code. Not live.
2. Counts equal the viewer's orders per status, staff and customer: pass by test and code. Not live.
3. Same line for sort=customer, date, total: pass by test and code. Not live.
4. Zero counts and the empty list: pass by test and code. Not live.
5. Sum equals the visible orders, staff and customer: pass by test and code. Not live.
6. A customer's line counts only that customer's orders: pass by test and code. Not live.
7. New test file, and the listed existing tests still pass: pass (98 files, 1405 tests passed; test-result.json exitCode 0).

Live checks passed: 3 of 3 (the requests listed above). Failed: 0.
