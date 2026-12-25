# End to end check: issue-47, PR 74

The app ran at http://127.0.0.1:3000 (`aiReview.e2e.use`: api, browser). Its log is `zforge-work/e2e/app.log`; it has no first-account line, which matches a start with no ADMIN settings.

## API checks (`review http`)

| # | Request | Result | Criteria |
|---|---|---|---|
| 1 | POST /api/sign-in, wrong password | pass: 401 wrong_credentials | 1, 2 |
| 2 | POST /api/sign-in, zero-byte email | pass: 401 wrong_credentials, same body | 2 |
| 3 | POST /api/sign-in, empty password | pass: 401 wrong_credentials, same body | 2 |
| 4 | POST /api/sign-in, numeric password | pass: 401 wrong_credentials, same body | 2 |
| 5 | POST /api/sign-in, unknown email | pass: 401 wrong_credentials, same body | 2 |
| 6 | POST /api/sign-in, missing email | pass: 401 wrong_credentials, same body | 2 |
| 7 | POST /api/sign-in, email over 254 characters | pass: 401 wrong_credentials, same body | 2 |
| 8 | POST /sign-in, form with a wrong pair | pass: 401 page with data-code="wrong_credentials", no set-cookie | 5 |
| 9 | POST /api/sign-out, unknown session cookie | pass: 204 with set-cookie | 6 |
| 10 | POST /api/sign-out, no cookie | pass: 204 with set-cookie | 6 |
| 11 | GET /sign-in | pass: 200, h1 "Sign in", form to /sign-in with email and password | 4 |
| 12 | GET /api/products, no cookie | pass: 200 | 13 |
| 13 | GET /, no cookie | pass: 200 | 13 |

## Browser checks (`review screenshot`)

- `review-e2e-1.png`: /sign-in shows the form with the Email and Password fields and the Sign in button (criterion 4).
- `review-e2e-2.png`: / (the overview) renders with no cookie (criterion 13).

## Not exercised live

- Success paths (criteria 1, 3, 5, 6, 7, 8, 9, 12): the app has no account and no sign-up, so no correct pair can be sent live. Each success path is covered by a passing trusted test (test-output.txt), which runs the real app against a real database.
- Sign-out's `Max-Age=0` value: the tool hides set-cookie values; the trusted sign-out test asserts it.
- Criterion 8 (concurrent start) and criterion 10's log lines for the settings: covered by trusted tests; the running app had no ADMIN settings, and app.log shows no bootstrap line.

Result: 15 checks passed, 0 failed.
