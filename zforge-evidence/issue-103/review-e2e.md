# End to end review, issue-103 (PR 118)

App: http://127.0.0.1:3000 (started by zforge; /health answered 200). Evidence: `zforge-work/e2e/app.log`. No screenshots were taken: none of the seven criteria is about a page.

Limit: the review sign-in failed ("No try-out sessions: sign in is not possible in this run", app.log lines 11-22), so no role Cookie exists. Every request below was sent without a valid session. Checks that need a signed-in session were not run.

| # | Request (review http) | Result | Evidence |
|---|---|---|---|
| 1 | GET /health | 200, pass: no line for /health | app.log has no /health line |
| 2 | GET /api/me?token=review-probe | 401, pass: path logged without query | app.log:23 |
| 3 | GET /typed-probe-review/abc | 303, pass: logged (unmatched) | app.log:24 |
| 4 | POST /api/sign-out (no session) | 204, pass: one line, status 204 | app.log:25 |
| 5 | POST /api/sign-out, Origin: https://other.example | 403, pass: one line, matched path | app.log:26 |
| 6 | GET /orders (no session) | 303, pass: one line, matched path | app.log:27 |
| 7 | POST /api/sign-in, body "not json" | 400, pass: one line, matched path, body absent | app.log:28 |
| 8 | HEAD /health | 303, pass: method HEAD, path (unmatched) | app.log:29 |
| 9 | GET /api/me with Cookie session=review-cookie-probe and X-Probe: header-probe-review | 401, pass: neither value in the line | app.log:30 |

Criteria covered: 1, 2, 3, 4 and 6 end to end. Criterion 5 (client abort) cannot be sent with the review tool; it rests on the passing test named in findings.json. Criterion 7 is about the package metadata and the tests, not the running app; see findings.json.

Totals: 9 passed, 0 failed.
