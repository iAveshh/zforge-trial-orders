# End to end review, issue-50 (round 2)

App checked at http://127.0.0.1:3000 (`/health` answered 200 with database and invoice service ok). The reviewer has no admin or staff credentials and does not create accounts, so checks that need a signed-in admin, staff or customer are not exercised here. They are marked unverified in findings.json and need a person's check.

## Checks sent

| Criterion | Request | Result | Pass or fail | Evidence |
|---|---|---|---|---|
| 16 | `GET /admin/accounts`, no session | 303, location `/sign-in` | pass | command output |
| 16 | `POST /admin/accounts`, no session | 303, location `/sign-in` | pass | command output |
| 16 | `POST /admin/accounts/1/active`, no session | 303, location `/sign-in` | pass | command output |
| 16 | `GET /sign-in` (screenshot of the sign-in page) | 200, page with no Accounts link | pass | review-e2e-1.png |
| 6 (partial) | `POST /api/sign-in` with an unknown email | 401 `wrong_credentials`, "The email or password is wrong" | pass (partial: the switched-off case is not reached) | command output |
| 2, 13 (partial) | `GET /api/me`, no session | 401 `sign_in_required` | pass (partial: no staff or customer session) | command output |

## Not exercised here (no signed-in session)

Criteria 1, 2 (admin and staff/customer parts), 3, 4, 5, 6 (switched-off account), 7, 8, 9, 10, 12, 13 (staff and customer parts), 14 and 15 (admin-visible link) need an admin session or an account that is switched off. They are unverified; the trusted test run covers them (test/admin-accounts.test.ts, 32 tests, all passed), but the app check is left to a person.

## Counts

Passed: 3 criterion checks fully exercised (criterion 16 on three routes plus the screenshot is counted once per route group); failed: 0.
