# End to end review, issue-103 (PR 118)

The app ran at http://127.0.0.1:3000 (the ready check answered 200). Requests were sent with `node .zforge/zforge.mjs review http`; the log is `zforge-work/e2e/app.log`. No screenshot was taken: the change has no page output. Signed-in requests used the review accounts from the app log.

Side effect: the POST /api/sign-out probe with the staff review cookie (log line 27) deleted that staff session in the throwaway review database. The staff review session is no longer valid for the rest of this run.

## Criterion 1: one line per request, four fields, pino

- PASS: GET /api/me?token=review-probe, 200. Log line 23: method GET, path /api/me, status 200, ms 2. No query string.
- PASS: GET /api/me with an X-Probe header, 200. Log line 22: method GET, path /api/me, status 200, ms 7.

## Criterion 2: GET /health writes no line

- PASS: GET /health, 200. No line for it in app.log.
- PASS: HEAD /health, 303. Log line 29: method HEAD, path (unmatched), status 303. Only GET /health is skipped.

## Criterion 3: no query string, body, header, cookie, session or unmatched text

- PASS: the query probe (line 23), the header and cookie probes (line 22), and the body probe (line 27) appear in no line.
- PASS: GET /typed-probe-review/abc, 404. Log line 24: path (unmatched); the typed text is absent.

## Criterion 4: error responses log once with their status

- PASS: GET /typed-probe-review/abc, 404. Line 24, status 404.
- PASS: POST /api/sign-out with a foreign Origin, 403. Line 25, status 403.
- PASS: POST /api/sign-in with a body that is not JSON, 400. Line 26, status 400.
- PASS: GET /api/nothing-here-review, 404. Line 30, status 404.

## Criterion 5: a client that abandons its request writes exactly one line

- NOT EXERCISED LIVE: the review tool cannot abort a request. Covered by test/request-logging.test.ts 'logs a client that aborts mid-request exactly once', which passed in test-output.txt.

## Criterion 6: refusals before the handler write one line with the matched path or (unmatched)

- PASS: foreign-origin POST /api/sign-out, 403. Line 25, path /api/sign-out.
- PASS: refused body POST /api/sign-in, 400. Line 26, path /api/sign-in.
- PASS: GET /orders with no session, 303. Line 28, path /orders.
- PASS: HEAD /health, 303. Line 29, path (unmatched).

## Criterion 7: pino pinned, lock recorded, PR names the version and Node >=22

- NOT EXERCISED END TO END: a file check only. package.json and package-lock.json pin 10.4.0. The Node >=22 compatibility of pino 10.4.0 cannot be checked here, so the criterion is unverified (see findings.json).

Totals: 10 requests passed, 0 failed (see e2e.json).
