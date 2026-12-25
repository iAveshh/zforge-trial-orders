# End to end review: issue-49 (PR 76)

App checked at http://127.0.0.1:3000 (`aiReview.e2e.ready`). The app had started (`zforge-work/e2e/app.log`). No `aiReview.e2e.command` is set. No session credentials are available to this review, and the review commands send no cookie, so checks that need a signed-in admin, staff or customer session were not sent live. Those criteria are checked through the trusted test run (`zforge-evidence/issue-49/test-output.txt`, all 1362 tests passed in the admin and staff projects) and by reading the code. Each is marked below.

## Checks sent (api)

| # | Request | Result | Criterion | Pass |
|---|---|---|---|---|
| 1 | GET /health | 200, database ok, invoice service ok | 2 | pass |
| 2 | GET /api/orders, no session | 401 sign_in_required | 1 | pass |
| 3 | GET /orders, no session | 303 to /sign-in | 1 | pass |
| 4 | HEAD /orders, no session | 303 to /sign-in | 1 | pass |
| 5 | PUT /api/orders, no session | 401 sign_in_required | 1 | pass |
| 6 | GET /api/nope, no session | 401 sign_in_required | 1 | pass |
| 7 | GET /api/orders?x=1, no session | 401 sign_in_required | 1 | pass |
| 8 | HEAD /health, no session | 303 to /sign-in (not an open spelling) | 1, 2 | pass |
| 9 | GET /health/, no session | 303 to /sign-in (not an open spelling) | 1, 2 | pass |
| 10 | GET /sign-in, no session | 200, sign-in form | 2 | pass |
| 11 | POST /api/sign-out, no session | 204 | 2 | pass |
| 12 | GET /, no session | 303 to /sign-in | 1 | pass |
| 13 | POST /api/orders, Origin http://evil.example, no session | 403 foreign_origin | 11 | pass |
| 14 | POST /api/orders, malformed JSON, no session | 400 invalid_input | 11 | pass |
| 15 | GET /api/orders, unknown session cookie | 401 sign_in_required (same as no session) | 10 | pass |

## Screenshots (browser)

- review-e2e-1.png: GET /sign-in, the open sign-in page, form shown. Criterion 2. Pass.
- review-e2e-2.png: GET /orders with no session, shows the sign-in page after the redirect. Criterion 1. Pass.

## Criteria checked without a live session

- Criteria 3, 4, 5, 6, 7, 8 and 9 (admin, staff and customer answers): checked by the passing tests named in `findings.json` and by reading the code. Not sent live: no session credentials.
- Criterion 11, oversized body (413): covered by a passing test; not sent live (110 kB body).
- Criterion 12 (documentation): read in README.md and docs/api.md; the docs test passed.

## Totals

Passed: 17 (15 requests and 2 screenshots). Failed: 0.
