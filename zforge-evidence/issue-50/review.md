# Review

Reviewed `git diff main...HEAD` (src, db, docs, README and tests; 30 files, 2174 insertions, 36 deletions in total including evidence) against `zforge-evidence/issue-50/spec.md`. No `/code-review` or `/simplify` run was needed: the diff was read by hand in this run.

## Spec compliance

Each acceptance criterion was checked against the code path and the test that covers it.

- AC1 list page: `listAccounts` (`src/accounts/store.ts`) selects id, email, role, customer_id and active, never `password_hash`. Test: `test/admin-accounts.test.ts` ("shows admin every account ...", "lists every account with id, email, role, customerId and active, and no password hash").
- AC2 admin only: `GET /admin/accounts` checks `account?.role !== 'admin'` and answers 403 `not_allowed` (`src/accounts/routes.ts`). Test: "answers a staff or customer session 403 not_allowed, with no account data".
- AC3 add form: success redirects to `/admin/accounts`. Test: "creates an account from the form and redirects to the page ...".
- AC4 same answers as `POST /api/accounts`: the form calls `createAccountAs` with the same input, and a filled customer id for admin or staff reaches the service and is refused 400 `invalid_input`. Test: "answers each refusal the way POST /api/accounts does for the same input, and creates nothing".
- AC5 switch on and off: `setAccountActive` updates the flag, then redirects. Test: "switches an account off and on from the form ...".
- AC6 off account cannot sign in: `signIn` checks `!account.active` with the same `wrong_credentials`; `createSession` refuses an insert during a switch-off (`FOR SHARE`). Tests: "refuses a switched-off account with its correct password ...", "answers the same wrong_credentials on both sign-in routes ...", "refuses createSession during a switch-off ...".
- AC7 open session stops on the next request: `findSessionAccount` filters `accounts.active`, and a switch-off deletes the sessions in the same transaction. Tests: "refuses a session of an account that is switched off with 401 sign_in_required on the next request", "signs a switched-off account out ...".
- AC8 switching on does not revive sessions: "removes the sessions of an account when it is switched off, and switching it on does not revive them".
- AC9 self-switch refused: `setAccountActive` checks `id === caller.id` before the lock. Tests: "refuses an admin who posts their own id, and the account stays on", "refuses each switch with nothing changed ...".
- AC10 unknown id 404: the target row lock finds no row and `notFound` is thrown. Test: "answers an unknown account id 404".
- AC11 migration default: `db/migrations/016_account_active.sql` adds `active boolean NOT NULL DEFAULT true`. Test: `test/account-roles-migration.test.ts` "makes an account that existed before migration 016 active".
- AC12 invalid or missing `active`: the route throws `invalid` before the service call. Test: "answers a missing or unknown active value 400 invalid_input, and changes nothing".
- AC13 staff or customer refused before field checks: the role check is the first line of each of the three routes. Tests: "answers a staff or customer session 403 before the active value is checked ...", "answers a staff or customer session 403 before any field is checked ...".
- AC14 caller no longer an active admin under the lock: `ACTIVE_ADMINS_LOCK` is re-read and `admins.some(...)` is checked. Test: "refuses a caller that says admin but is no longer an active admin in the database, with nothing changed".
- AC15 link for admins only: `navigation()` in `src/web/layout.ts` adds the link only when `viewer?.role === 'admin'`. Test: "shows the Accounts link to an admin only".
- AC16 signed-out request: `src/app.ts` (lines 182-186, unchanged) answers 303 to `/sign-in` for a page and 401 `sign_in_required` for the API before the route runs. Tests: "sends a request with no session to sign-in" (three places).
- AC17 docs: `docs/api.md` and the accounts paragraph in `README.md` describe the page, its two posts, the access rule, `wrong_credentials` for an account that is off, and `not_allowed`. Tests: "documents the page, its two posts ... in docs/api.md", "says in README.md that admins manage accounts in the browser ...".

## Correctness

- The switch lock order is: `SWITCH_LOCK` advisory lock, then the active admin rows `ORDER BY id`, then the target row. Every switch takes the same order, so two switches cannot deadlock. The caller is re-checked under the lock.
- The sign-in insert `INSERT ... SELECT ... WHERE active FOR SHARE` inserts nothing during a switch-off, and `signIn` then answers `wrong_credentials`, logging the same line as a wrong password.
- `createAccountAs` share-locks the caller row for the insert, so an admin switched off while the password is hashed creates nothing.
- `formCustomerId` maps a blank field to `undefined`, as the API does, and passes any other value to `formWhole`.
- The sign-in order keeps the dummy-hash path for an unknown email, so timing does not change.
- No defect found in this pass.

## Code quality

- `ViewerAccount.active` is always true for a live session, as its comment says; nothing else depends on it.
- The admin's own row has no switch form (`adminAccountsPage` takes `viewerId`). The server still refuses a self-switch.
- No dead code or unrelated change was found in `src/`. The `navigation()` change keeps the staff navigation markup as it was.

## Findings

- Open, nit (`test/staff-session.test.ts`): the title of the test "never answers a staff session 401 or 403, on any route, except POST /api/accounts (an admin-only rule)" is out of date. The test also exempts the three new admin routes (which answer 403 to staff, as the spec requires). The assertion is correct; only the title is misleading. Not fixed in this run, to avoid a change after the test run; left open for a later change.
- No new findings in this verify pass beyond the nit above. Nothing was changed in this run.
- The earlier review finding f-1 (the admin's own row offered a switch-off the server refuses) is fixed on this branch: `adminAccountsPage` renders no switch form on the viewer's own row, covered by "shows no switch form on the viewer's own row, and a switch form on every other row".

## AI-review gate (for the human reviewer)

`ai-review.json` records `green: false`, because the AI reviewer could not check acceptance criteria 1-10 and 12-15 without an admin session. Their code paths and the tests above passed in this run's test output. This review does not clear that gate; a person must check those criteria or accept the review with the override label.
