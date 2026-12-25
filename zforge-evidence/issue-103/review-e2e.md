# End to end: issue-103 (PR 118), ai-review round 6

The app ran at http://127.0.0.1:3000 (started by zforge; the app log is zforge-work/e2e/app.log). I sent requests with `review http` and read the request lines the app wrote to app.log. The browser was not needed: the criteria concern the request log, which the API calls and the log show. No screenshots were taken.

Each check below was sent to the app, and its line was read from app.log (lines 22-29).

| # | Request | Response | Log line | Result | Criteria |
|---|---|---|---|---|---|
| 1 | GET /health | 200 | none (line absent) | pass | 2 |
| 2 | GET /api/me?token=review-probe, no session | 401 | line 22: /api/me, 401, integer ms | pass | 1, 3, 6 |
| 3 | GET /api/orders?token=probe-query-xyz, staff Cookie, X-Probe header | 200 | line 23: /api/orders, 200, ms 3; no query, header or cookie | pass | 1, 3 |
| 4 | POST /api/sign-out, Origin https://other.example | 403 foreign_origin | line 24: POST /api/sign-out, 403 | pass | 4, 6 |
| 5 | POST /api/sign-in, malformed JSON body containing body-probe-qrs | 400 invalid_input | line 25: POST /api/sign-in, 400; no body text | pass | 3, 4, 6 |
| 6 | GET /typed-probe-xyz/abc, no session | 303 to /sign-in | line 26: (unmatched), 303; typed text absent | pass | 3, 6 |
| 7 | GET /api/nothing-here-xyz, staff Cookie | 404 not_found | line 27: (unmatched), 404 | pass | 4 |
| 8 | HEAD /health, no session | 303 to /sign-in | line 28: HEAD (unmatched), 303 | pass | 6 |
| 9 | GET /orders, no session | 303 to /sign-in | line 29: /orders, 303 | pass | 6 |

Not exercised live:
- Criterion 5 (a client that abandons the request): review http cannot abort a request. The test 'logs a client that aborts mid-request exactly once' passed in test-output.txt, and the code logs once on the response close event.
- Criterion 7 (Node >=22 compatibility of pino 10.4.0): a check of the packages and the registry, not an app request. See findings.json.

Totals: 9 checks passed, 0 failed.
