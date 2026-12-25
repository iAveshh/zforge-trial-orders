# End to end: issue-50 (PR 77)

App: http://127.0.0.1:3000 (`/health` answered 200, database and invoice service ok).
No admin credentials are available to the reviewer, so no admin or staff session could be opened. Criteria that need one are not exercised here; they are `unverified` and need a person's decision.

## Exercised

- AC16 (pass): signed-out requests to the three new routes.
  - `GET /admin/accounts`: 303, location `/sign-in`.
  - `POST /admin/accounts`: 303, location `/sign-in`.
  - `POST /admin/accounts/1/active`: 303, location `/sign-in`.
  - Evidence: review-e2e-1.png (sign-in page, no Accounts link).
- Sign-in (not a criterion, context for AC6): `POST /api/sign-in` with an unknown account answered 401 `wrong_credentials`.
- `POST /api/accounts` with no session (context for AC13): 401 `sign_in_required`.

## Checked in the files, not end to end

- AC11 (pass by file and trusted test): migration 016 adds `active boolean NOT NULL DEFAULT true`.
- AC17 (pass by file and trusted test): `docs/api.md` section and `README.md` line 10.

## Not exercised (need an admin session)

AC1 to AC10, AC12 to AC15: unverified. Code reading and the trusted test results support them, but they were not sent to the running app.

## Counts

Exercised end to end: 1 passed (AC16), 0 failed.
