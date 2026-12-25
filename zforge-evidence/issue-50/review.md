# Review: issue-50 (admin accounts page)

Reviewed the diff against `main` (source, migration, docs, tests) against `zforge-evidence/issue-50/spec.md`.

## Spec compliance

Every acceptance criterion has a test that passed in the run recorded in `test-result.json` (1276 tests, 84 files, exit 0):

- AC1 to AC5, AC10, AC12 to AC16: test/admin-accounts.test.ts (the admin accounts page, the add-account form, the switch form).
- AC6 to AC9: test/admin-accounts.test.ts (switched-off accounts and sessions; sessions revive check).
- AC11: test/account-roles-migration.test.ts (migration 016 default).
- AC17: test/admin-accounts.test.ts (documentation checks for docs/api.md and README.md).

## Correctness

- The switch order matches the spec: not-admin 403, own id 403, lock the active admin rows in id order, re-check the caller under the lock, 404 for an unknown id, then update and delete sessions in the same transaction.
- Sign-in keeps one check order and one `wrong_credentials` answer for an account that is off. The insert guard in `createSession` refuses a session written during a switch-off.
- The session lookup filters on `accounts.active`, so access ends on the next request.
- The form posts reuse `createAccountAs`, so they give the same answers as `POST /api/accounts`.
- The navigation link is shown to an admin only; staff navigation output is unchanged.

## Code quality

- No dead code was found in the changed files. `setAccountActive` returns `{ id, active }`, which the route does not use; that is harmless.
- No unrelated changes: the diff touches only the accounts modules, the navigation, one migration, the docs and the tests named in the spec.
- Existing tests were changed only as the spec lists (column list, migration 015 test, staff-session exemption limited to the three new routes and the admin link). The staff-session exemption is narrow: every other page is still compared for admin and staff.

## Findings

No finding needs a fix. Nothing was committed in this run, and no finding is open.
