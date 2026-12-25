# End to end checks, issue-50 (PR 77)

The app ran at http://127.0.0.1:3000 (the `aiReview.e2e.ready` address). Requests went through `node .zforge/zforge.mjs review http`, using the try-out sessions zforge printed in its log. Screenshots went through `review screenshot`.

Some of my first requests were sent wrongly (a `--form` body the page does not read, and body files with a trailing newline). Those were my request-format errors, not app failures; each was re-sent correctly and only the correct results are counted here.

| # | Criterion | Check | Result |
|---|---|---|---|
| 1 | 1, 15 | GET /admin/accounts as admin: 200, lists all accounts with role, customer, On/Off; Accounts link in nav | pass |
| 2 | 2, 13 | GET /admin/accounts as staff: 403 not_allowed, no account data | pass |
| 3 | 2 | GET /admin/accounts as customer: 403 not_allowed | pass |
| 4 | 3 | POST /admin/accounts (form), admin, staff role: 303 to /admin/accounts; account listed | pass |
| 5 | 4 | Customer role with blank customer id: form and API both 400 invalid_input; nothing created | pass |
| 6 | 4 | Admin role with a customer id: form and API both 400 invalid_input; nothing created | pass |
| 7 | 4 | Email already in use: form and API both 409 email_taken; nothing created | pass |
| 8 | 9 | Admin posts own id to the switch: 403 not_allowed; account stays on | pass |
| 9 | 13 | Staff posts switch with active=maybe: 403 not_allowed (before the field check) | pass |
| 10 | 13 | Customer posts switch-off: 403 not_allowed | pass |
| 11 | 12 | Admin switch with active missing: 400 invalid_input; account unchanged | pass |
| 12 | 10 | Admin switch of unknown id 999999: 404 not_found | pass |
| 13 | 5, 6 | Admin switch-off of ev-one: 303 to /admin/accounts | pass |
| 14 | 6 | Sign-in as ev-one with its correct password while off: 401 wrong_credentials | pass |
| 15 | 7 | Admin switch-off of review-staff (live session): 303 | pass |
| 16 | 7 | Same staff session, GET /api/me: 401 sign_in_required | pass |
| 17 | 7 | Same staff session, GET /orders: 303 to /sign-in | pass |
| 18 | 8 | Admin switch-on of review-staff: 303; the old staff session still gets 401 sign_in_required | pass |
| 19 | 5 | Admin switch-on of ev-one: 303; sign-in as ev-one then works (200) | pass |
| 20 | 15 | Customer GET /orders: navigation shows only Orders (no Accounts link) | pass |
| 21 | 16 | Signed out: GET /admin/accounts 303 to /sign-in | pass |
| 22 | 16 | Signed out: POST /admin/accounts/4/active 303 to /sign-in | pass |
| 23 | 16 | Signed out: POST /admin/accounts 303 to /sign-in | pass |
| 24 | 16 | Signed out: POST /api/accounts 401 sign_in_required | pass |
| 25 | 13 | Customer POST /admin/accounts with role owner and customerId abc: 403 not_allowed before any field check; nothing created | pass |
| 26 | 15 | Screenshot review-e2e-1.png of /admin/accounts with no session: the sign-in page, with no Accounts link | pass |

Not exercised live, and why:
- Criterion 14 (a caller who lost admin status under the lock) needs a concurrent switch and a demoted admin. The trusted test (test-output.txt) covers it and passed.
- Criterion 11 (the migration default) is covered by the trusted migration test and the migration file.
- Criterion 17 (documentation) was checked by reading docs/api.md and README.md and by the trusted documentation tests.
- The admin's own page could not be screenshotted, because the screenshot command sends no session cookie. The admin page was checked over HTTP instead (check 1).

Evidence files: review-e2e-1.png.
