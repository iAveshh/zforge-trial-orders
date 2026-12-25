# End to end review, issue-103 (PR 118)

App checked at http://127.0.0.1:3000 with `review http` (api) only. Criteria 1 to 4 and 6 were checked against the running app and its log `zforge-work/e2e/app.log`. No page was checked: the criteria concern the log, not a page, so no screenshot was taken.

Requests sent and the log lines they produced (log lines 22 to 27):

| Request | Response | Log line | Criteria | Result |
|---|---|---|---|---|
| GET /health | 200 | none (line count unchanged) | 2 | pass |
| GET /api/orders, signed in as customer, with header X-Probe | 200 | line 22: GET /api/orders 200, four fields, no header value | 1, 3 | pass |
| GET /api/nothing-here-xyz, signed in as customer | 403 | line 23: GET (unmatched) 403 | 3, 4 | pass |
| GET /typed-probe-xyz/abc | 303 to /sign-in | line 24: GET (unmatched) 303 | 3, 6 | pass |
| POST /api/sign-out, foreign Origin | 403 foreign_origin | line 25: POST /api/sign-out 403 | 4, 6 | pass |
| GET /api/me?token=probe-query-xyz, no session | 401 | line 26: GET /api/me 401, no query string | 1, 3, 6 | pass |
| POST /api/sign-in, malformed JSON body | 400 invalid_input | line 27: POST /api/sign-in 400, no body text | 4, 6 | pass |

Not checked end to end:
- Criterion 5 (client abandons the request): `review http` cannot abort a request. Checked by the test 'logs a client that aborts mid-request exactly once' (test-output.txt, passed).
- Criterion 7 (package pin and Node >=22 compatibility in the pull-request description): not an app behaviour. See findings.json, criterion 7, unverified.

Result: 7 checks passed, 0 failed.
