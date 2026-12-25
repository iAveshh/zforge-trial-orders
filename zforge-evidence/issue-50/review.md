# Review

Reviewed `git diff main...HEAD` against `zforge-evidence/issue-50/spec.md`: the source, migration, docs, README and tests. The diff was read by hand in this run; `/code-review` and `/simplify` were not run.

## Spec compliance

Each acceptance criterion was checked against its code path and the test that covers it.

- AC1 list page: `listAccounts` (`src/accounts/store.ts`) selects id, email, role, customer_id and active, never `password_hash`. Test: `test/admin-accounts.test.ts` "shows admin every account with its email, role, customer id and on or off state, and no password hash".
- AC2 admin only: `GET /admin/accounts` checks `account?.role !== 'admin'` and answers 403 `not_allowed` (`src/accounts/routes.ts`). Test: "answers a staff or customer session 403 not_allowed, with no account data".
- AC3 add form: success redirects to `/admin/accounts`. Test: "creates an account from the form and redirects to the page, for a customer and for a blank customer on staff".
- AC4 same answers as `POST /api/accounts`: the form calls `createAccountAs` with the same input; a filled customer id for admin or staff reaches the service and is refused 400 `invalid_input`. Test: "answers each refusal the way POST /api/accounts does for the same input, and creates nothing".
- AC5 switch on and off: `setAccountActive` updates the flag, then the route redirects. Test: "switches an account off and on from the form: 303 to the page, and the state changes".
- AC6 an off account cannot sign in: `signIn` checks `!account.active` with the same `wrong_credentials`; `createSession` refuses an insert during a switch-off (`FOR SHARE`). Tests: "refuses a switched-off account with its correct password, with the same error and log line as a wrong password"; "answers the same wrong_credentials on both sign-in routes for an account that is switched off"; "refuses createSession during a switch-off, with wrong_credentials, and writes no session".
- AC7 an open session stops on the next request: `findSessionAccount` filters `accounts.active`, and a switch-off deletes the account's sessions in the same transaction. Tests: "refuses a session of an account that is switched off with 401 sign_in_required on the next request"; "signs a switched-off account out: its page redirects to sign-in and GET /api/me answers 401 on the next request".
- AC8 switching on does not revive sessions: "removes the sessions of an account when it is switched off, and switching it on does not revive them".
- AC9 self-switch refused: `setAccountActive` checks `id === caller.id` before the update. Tests: "refuses an admin who posts their own id, and the account stays on"; "refuses each switch with nothing changed: no caller, a non-admin, the caller's own id, an unknown id".
- AC10 unknown id 404: the target row lock finds no row and `notFound` is thrown before any update. Test: "answers an unknown account id 404".
- AC11 migration default: `db/migrations/016_account_active.sql` adds `active boolean NOT NULL DEFAULT true`. Test: `test/account-roles-migration.test.ts` "makes an account that existed before migration 016 active".
- AC12 invalid or missing `active`: the route throws `invalid` before the service call. Test: "answers a missing or unknown active value 400 invalid_input, and changes nothing".
- AC13 staff or customer refused before field checks: the role check is the first line of each of the three new routes. Tests: "answers a staff or customer session 403 before the active value is checked, and changes nothing"; "answers a staff or customer session 403 before any field is checked, and creates nothing".
- AC14 caller no longer an active admin under the lock: `ACTIVE_ADMINS_LOCK` is read and `admins.some(...)` is checked before the update. Test: "refuses a caller that says admin but is no longer an active admin in the database, with nothing changed".
- AC15 link for admins only: `navigation()` in `src/web/layout.ts` adds the link only when `viewer?.role === 'admin'`. Test: "shows the Accounts link to an admin only".
- AC16 signed-out request: the gate in `src/app.ts` answers before the route runs (303 to `/sign-in` for a page, 401 `sign_in_required` for the API); `OPEN_ROUTES` is unchanged. Tests: "sends a request with no session to sign-in" (three places).
- AC17 docs: `docs/api.md` and the accounts paragraph in `README.md` describe the page, its two posts, the access rule, `wrong_credentials` for an account that is off, and `not_allowed`. Tests: "documents the page, its two posts, the switch-off answer and the refusals in docs/api.md"; "says in README.md that admins manage accounts in the browser and can switch them off and on".

## Correctness

- Lock order for a switch: the `SWITCH_LOCK` advisory lock, then the active admin rows `ORDER BY id`, then the target row. Every switch takes the same order, so two switches cannot deadlock; the caller is re-checked under the lock.
- The sign-in insert (`INSERT ... SELECT ... FROM accounts WHERE id = $2 AND active FOR SHARE`) writes nothing during a switch-off; `signIn` then answers `wrong_credentials` and logs the same line as a wrong password.
- `createAccountAs` share-locks the caller's row for its insert, so an admin switched off while the password is hashed creates nothing.
- `formCustomerId` maps a blank field to `undefined`, as the API leaves it out, and passes any other value to `formWhole`; the service refuses a filled id for admin or staff.
- The unknown-email path keeps the dummy-hash check, so the answer takes as long as a wrong password.
- No defect found in this pass.

## Code quality

- `ViewerAccount.active` is always true for a live session, as its comment says; nothing depends on it being false.
- The admin's own row has no switch form (`adminAccountsPage` takes `viewerId`); the server still refuses a self-switch.
- No dead code or unrelated change found in `src/`. The `navigation()` change keeps the staff navigation markup as it was.
- `package.json` and the lock file are not changed by this branch.

## Findings

- Open, nit (`test/staff-session.test.ts`, line 50): the title "never answers a staff session 401 or 403, on any route, except POST /api/accounts (an admin-only rule)" is out of date. The test also exempts the three new admin routes, which answer 403 to staff as the spec requires (`adminOnly` at lines 57-59). The assertion is correct; only the title is misleading. Left open in this run, because changing it would need a fresh test run; a later change can fix the title.
- Nothing else found. No code was changed in this verify run.
- The earlier review finding about the admin's own row offering a switch-off is fixed on this branch: "shows no switch form on the viewer's own row, and a switch form on every other row" covers it.

## AI-review gate (for the human reviewer)

`ai-review.json` records `green: false`: the AI reviewer could not check acceptance criteria 1-10 and 12-15 without an admin session. The tests above cover those criteria and passed in this run's test output. This review does not clear that gate; a person must check those criteria or accept the review with the override label.
