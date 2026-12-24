# End to end review, issue-47 (PR 74)

The app was running at http://127.0.0.1:3000 (the `aiReview.e2e.ready` address answered). Requests were sent with `node .zforge/zforge.mjs review http` and `review screenshot`. Bodies are under `zforge-work/review/data/`.

## Checks

| # | Request | Expected | Result | Evidence |
|---|---|---|---|---|
| 1 | POST /api/sign-in, wrong password | 401 wrong_credentials | pass | 401 `{"error":{"code":"wrong_credentials",...}}` |
| 2 | POST /api/sign-in, zero-byte email | 401 wrong_credentials | pass | same body as check 1 |
| 3 | POST /api/sign-in, empty password | 401 wrong_credentials | pass | same body as check 1 |
| 4 | POST /api/sign-in, numeric password | 401 wrong_credentials | pass | same body as check 1 |
| 5 | POST /api/sign-out, no cookie | 204 and a session cookie | pass | 204 with set-cookie (value hidden by the tool) |
| 6 | POST /api/sign-out, unknown cookie | 204 and a session cookie | pass | 204 with set-cookie (value hidden by the tool) |
| 7 | GET /sign-in | 200, h1 "Sign in", form posting to /sign-in with email and password | pass | HTML as specified; `review-e2e-1.png` |
| 8 | POST /sign-in (form), wrong pair | 401 error page, data-code wrong_credentials, no cookie | pass | `<p data-code="wrong_credentials">`, no set-cookie |
| 9 | Screenshot /sign-in | page renders | pass | `review-e2e-1.png` shows the heading, two fields and the button |
| 10 | GET / | 200, existing page unchanged | pass | 200 Overview page |
| 11 | GET /api/products | 200, existing route unchanged | pass | 200 `{"products":[]}` |

Passed: 11. Failed: 0.

## Not exercised live

- A successful sign-in (API and form), and sign-out of a real session: the running app has no account and no known credentials, and the app has no sign-up. These criteria (1, 3, 5, 6, 7, 8, 9, 12) are checked by the trusted test results, which passed (`zforge-evidence/issue-47/test-output.txt`), and by reading the code.
- The first-account bootstrap (criteria 8 and 9): the app log (`zforge-work/e2e/app.log`) has no bootstrap line, so the running app had neither `ADMIN_EMAIL` nor `ADMIN_PASSWORD` set. The creation and concurrency cases are checked by the trusted tests.
- The `Max-Age=0` value of the sign-out cookie: the tool hides set-cookie values. The trusted test checks it.

## Note

The spec's Open questions section reads "None.", while the review facts say it lists 1 open question. No open question item was found in the spec, so no question finding is raised for it. The one decision raised (`d-1`) is a privacy trade-off the review rules require.
