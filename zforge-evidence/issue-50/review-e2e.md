# End to end: issue-50 (PR 77), round 4

The app ran at http://127.0.0.1:3000. The reviewer has no admin session, so every check below is made without a session, and the admin-only criteria are judged from the code and the trusted test run (test-output.txt), not from live requests.

## Live checks (api and browser)

| # | Request or page | Expected | Result | Evidence |
|---|---|---|---|---|
| 1 | `GET /admin/accounts`, no session | 303 to `/sign-in` | pass (303, location /sign-in) | review http |
| 2 | `POST /admin/accounts`, no session, form body | 303 to `/sign-in`, nothing created | pass (303, location /sign-in) | review http |
| 3 | `POST /admin/accounts/1/active`, no session, `active=off` | 303 to `/sign-in`, nothing changed | pass (303, location /sign-in) | review http |
| 4 | `POST /api/sign-in`, unknown email | 401 `wrong_credentials`, same message | pass (401, `wrong_credentials`) | review http |
| 5 | `GET /api/me`, no session | 401 `sign_in_required` | pass (401, `sign_in_required`) | review http |
| 6 | `POST /api/accounts`, no session | 401 `sign_in_required` | pass (401, `sign_in_required`) | review http |
| 7 | `POST /admin/accounts/1/active` from a foreign Origin, no session | 403 `foreign_origin` | pass (403, `foreign_origin`) | review http |
| 8 | Sign-in page screenshot, no session | No "Accounts" link in the navigation | pass | review-e2e-1.png |

Totals for the live checks: 8 passed, 0 failed.

## Admin-only criteria, not exercised live

No admin, staff or customer session exists for the reviewer to use, so these criteria were not sent as live requests. Each was checked against the code and the trusted test run in `zforge-evidence/issue-50/test-output.txt`, where the named test passed:

- Criteria 1, 2 (admin and staff/customer answers), 3, 4, 5, 7, 8, 9, 10, 12, 13 (staff and customer), 14 and 15 (admin link): the named tests in `test/admin-accounts.test.ts` passed in the trusted run (34 tests in that file, all passed).
- Criterion 6 (correct password for an off account): the named sign-in tests passed in the trusted run; live, only the unknown-email answer was checked.
- Criterion 11 (migration default): the migration test passed in the trusted run; the SQL is one line in `db/migrations/016_account_active.sql`.
- Criterion 17 (docs): read in `docs/api.md` and `README.md`; the documentation tests passed.

A person who wants these seen live should sign in as an admin and check `/admin/accounts`, the add form and a switch.
