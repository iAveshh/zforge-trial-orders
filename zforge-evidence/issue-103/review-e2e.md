# End to end review (issue-103, PR 118)

App: http://127.0.0.1:3000 (ready). Checks sent with `review http` and `review screenshot`. Log lines are in `zforge-work/e2e/app.log` lines 22 to 31.

| # | Check | Criterion | Result | Evidence |
|---|-------|-----------|--------|----------|
| 1 | GET /health (no session needed) answers 200 with status ok | 2 | pass | app.log has no /health line |
| 2 | GET /api/me, signed in as admin, answers 200 | 1 | pass | app.log line 22 (GET /api/me 200, integer ms) |
| 3 | GET /api/me?token=review-probe with X-Probe header, signed in | 3 | pass | app.log line 23: path /api/me; no probe value in lines 22-31 |
| 4 | GET /typed-probe-review/abc, signed in, no route matches (404) | 1, 3, 4 | pass | app.log line 24: (unmatched), 404; typed text absent |
| 5 | POST /api/sign-out with foreign Origin (403 foreign_origin) | 4, 6 | pass | app.log line 25: /api/sign-out 403 |
| 6 | GET /api/me with no session (401 sign_in_required) | 4, 6 | pass | app.log line 26: /api/me 401 |
| 7 | GET /orders with no session (303 to /sign-in) | 6 | pass | app.log line 27: /orders 303 |
| 8 | GET /api/nothing-here-xyz, signed in (404 not_found) | 4 | pass | app.log line 28: (unmatched) 404 |
| 9 | POST /api/orders/1/lines with a body that is not JSON (400 invalid_input) | 4, 6 | pass | app.log line 29: /api/orders/1/lines 400; body absent |
| 10 | HEAD /health with no session (303) | 6 | pass | app.log line 30: method HEAD, path (unmatched), 303 |
| 11 | Sign-in page renders in the browser | (app check) | pass | review-e2e-1.png |

Not exercised end to end: criterion 5 (client abort). The review tool cannot abort a request. It is covered by the passing test `logs a client that aborts mid-request exactly once` in `zforge-evidence/issue-103/test-output.txt`.

Totals: 11 passed, 0 failed.
