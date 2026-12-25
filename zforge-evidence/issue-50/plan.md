# Plan: Sign-in: admin page (issue-50, PR 77)

Tier: high. Spec: `zforge-evidence/issue-50/spec.md` (approved as it stands; the revise feedback of PR 77 is already in it).

Test command for every "run" step: `bash scripts/test.sh` (typecheck, then `npm test`, then the invoice service tests). Build command: `npm run build`. Install: `bash scripts/install.sh`. The tests read the database from the environment (`ZFORGE_DB_URL`, `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`); no test or script sets or hard-codes them.

Each task ends green: its failing test is written first, the implementation follows, and `bash scripts/test.sh` passes before the commit.

## Files

- New: `db/migrations/016_account_active.sql`
- New: `test/admin-accounts.test.ts` (HTTP and service tests of the page, its posts and the switch)
- Changed: `src/accounts/store.ts`, `src/accounts/service.ts`, `src/accounts/routes.ts`, `src/accounts/pages.ts`, `src/web/layout.ts`
- Changed tests: `test/accounts.test.ts`, `test/account-roles-migration.test.ts`, `test/staff-session.test.ts`
- Changed docs: `docs/api.md`, `README.md`
- Possibly changed: `test/access-*.test.ts` or `test/helpers/access.ts`, only if the route-enumeration tests need it (see Risks).

## Task 1: the `active` column (migration 016)

Criterion 11.

1. Failing test: in `test/accounts.test.ts`, `creates accounts with the expected columns` expects `active` after `customer_id`. Add a test that an account inserted before 016 is active after it runs (in the migration test folder used by `test/account-roles-migration.test.ts`). Run `bash scripts/test.sh`; expected: the column test fails.
2. Implement `db/migrations/016_account_active.sql`: `ALTER TABLE accounts ADD COLUMN active boolean NOT NULL DEFAULT true;`
3. Run `bash scripts/test.sh`; expected: passes.
4. Commit: `Add accounts.active column (migration 016)`.

## Task 2: a switched-off account cannot sign in and its sessions stop

Criteria 6 and 7 (sign-in and session part).

1. Failing tests in `test/admin-accounts.test.ts` (service level, real database): an account with `active = false` and its correct password gets `wrong_credentials` (401, same message as a wrong password) from `signIn`, and the log line is the same as for a wrong password; `findSessionAccount` gives undefined for a session of an account with `active = false`. Run `bash scripts/test.sh`; expected: these fail.
2. Implement in `src/accounts/store.ts`:
   - `Account` gets `active: boolean`; `findAccountByEmail` selects `active` and returns it.
   - `findSessionAccount` adds `AND accounts.active` to its `WHERE`.
   - New `createSessionIfActive(pool, accountId): Promise<string | undefined>`: `INSERT INTO sessions (token_hash, account_id, expires_at) SELECT $1, id, now() + make_interval(days => $3) FROM accounts WHERE id = $2 AND active FOR SHARE`, returning the token only when one row was inserted. `createSession` keeps its `string` return, so the test helpers are unchanged.
3. Implement in `src/accounts/service.ts`: `signIn` checks `if (!account || !matches || !account.active)` and uses `createSessionIfActive`; an undefined result throws `wrongCredentials()`.
4. Update `test/account-roles-migration.test.ts`: after the 015 step, copy `016_account_active.sql`, run `migrate` and expect `['016_account_active.sql']` before the `findAccountByEmail` and `signIn` calls.
5. Run `bash scripts/test.sh`; expected: passes.
6. Commit: `Switched-off accounts cannot sign in and lose their sessions (issue-50)`.

## Task 3: the switch and the list (service and store)

Criteria 5, 8, 9, 10, 14. The 401 answer for a request with no caller (step 3.1) is the existing sign-in answer of criterion 16, not a new rule.

1. Failing tests in `test/admin-accounts.test.ts`:
   - `listAccounts` returns id, email, role, customerId and active for every account, and no `passwordHash` key.
   - `setAccountActive` refuses, with nothing changed in each case: no caller (401 `sign_in_required`); a caller who is not an admin (403 `not_allowed`); the caller's own id (403 `not_allowed`, "An admin cannot switch off their own account"); an unknown id (404).
   - A caller object that says admin, whose stored account is no longer an active admin: 403 `not_allowed`, nothing changed.
   - Switching off deletes that account's sessions; switching on again does not revive them (the old token gives undefined).
   - Two admins switching each other off at the same time (`Promise.all` of two calls): not both succeed, and one active admin remains.
   - Lock order: a spy on the client's queries during one switch asserts the admin-row lock statement is exactly `SELECT id FROM accounts WHERE role = 'admin' AND active ORDER BY id FOR UPDATE`; a second test holds that lock in an open transaction on a separate client, starts a switch, and checks the switch has not finished until the lock is released (a real concurrent switch).
   - Run `bash scripts/test.sh`; expected: these fail.
2. Implement in `src/accounts/store.ts`:
   - `listAccounts(pool)`: `SELECT id, email, role, customer_id, active FROM accounts ORDER BY lower(email)`, mapped to `{ id, email, role, customerId, active }`. It never selects `password_hash`.
   - `deleteSessionsOf(client, accountId)`: `DELETE FROM sessions WHERE account_id = $1`.
3. Implement in `src/accounts/service.ts`: `setAccountActive(pool, caller, id, active)` in `inTransaction`, in this order:
   1. `caller` undefined: 401 `sign_in_required`; not an admin: 403 `not_allowed` ("Only an admin can switch an account").
   2. `id === caller.id`: 403 `not_allowed`, "An admin cannot switch off their own account".
   3. `SELECT id FROM accounts WHERE role = 'admin' AND active ORDER BY id FOR UPDATE`. The caller's id must be among the returned ids; if not, 403 `not_allowed` and nothing changes.
   4. Lock and read the target row (`SELECT id FROM accounts WHERE id = $1`); none: 404 via the existing `notFound` helper with 'Account'.
   5. `UPDATE accounts SET active = $2 WHERE id = $1`; when `active` is false, also `DELETE FROM sessions WHERE account_id = $1`, in the same transaction.
   Returns `{ id, active }`.
4. Run `bash scripts/test.sh`; expected: passes.
5. Commit: `Admin switches accounts on and off, with sessions removed on switch-off (issue-50)`.

## Task 4: the page, its two posts, the link, and the staff-session test

Criteria 1, 2, 3, 4, 12, 13, 15, 16. Four commits, each green, in this order: 4a page and link, 4b add form, 4c switch form, 4d staff-session test.

### 4a: the page and the link

1. Failing tests in `test/admin-accounts.test.ts` over HTTP: `GET /admin/accounts` gives admin 200 with every account's email, role, customer id and on/off state, and no hash or password text; staff and customer get 403 `not_allowed` (a page answer, `data-code="not_allowed"`) with no account data; no cookie gives 303 to `/sign-in`. The "Accounts" link (`href="/admin/accounts"`) is in the page for admin and absent for staff and customer. Run `bash scripts/test.sh`; expected: these fail.
2. Implement `adminAccountsPage(accounts)` in `src/accounts/pages.ts` (table only for now); the `GET /admin/accounts` route in `src/accounts/routes.ts` (first step: `currentViewer()` must be an admin, else 403 `not_allowed`; not in `customerAllowed`); and the link in `navigation()` in `src/web/layout.ts`, shown only when `currentViewer()?.role === 'admin'`.
3. Run `bash scripts/test.sh`; expected: passes. Commit: `Admin accounts page and navigation link (issue-50)`.

### 4b: the add form

1. Failing tests: `POST /admin/accounts` with admin gives the same answer as `POST /api/accounts` for the same inputs: `email_taken` 409; `invalid_input` 400 for a blank customer id on a customer role, a filled customer id on an admin or staff role, a bad role, a bad email or password. A blank or absent customer field with admin or staff creates the account. A success is 303 to `/admin/accounts` and the new account is in the list; a refusal creates nothing. Staff or customer: 403 `not_allowed` before any field is checked (a body with a bad role still gets 403), nothing created. No cookie: 303 to `/sign-in`. Run `bash scripts/test.sh`; expected: these fail.
2. Implement the add form in `adminAccountsPage` (email, password, role as a select of admin, staff, customer, customerId as a text input; `POST /admin/accounts`) and the route: admin check first; role as given; `customerId` blank or absent becomes `undefined` for every role; a filled field is read with `formWhole` (non-numeric gives NaN, which `customerIdFor` refuses); a filled id with role admin or staff is passed on so that `customerIdFor` refuses it with 400, as `POST /api/accounts` does; `createAccountAs(pool, account, { email, password, role, customerId })`; redirect `/admin/accounts`.
3. Run `bash scripts/test.sh`; expected: passes. Commit: `Admin add-account form on the accounts page (issue-50)`.

### 4c: the switch form

1. Failing tests: `POST /admin/accounts/:id/active` with admin and `active=on` or `active=off` redirects 303 to `/admin/accounts` and the list changes; `active` missing or any other value gives 400 `invalid_input` with nothing changed; unknown id gives 404; staff or customer gives 403 `not_allowed` before the field is checked; no cookie gives 303 to `/sign-in`. An admin who posts their own id through the form gets 403 `not_allowed` and the account stays on. A switched-off account's session gives 303 to `/sign-in` for a page and 401 `sign_in_required` for `GET /api/me` on its next request. Run `bash scripts/test.sh`; expected: these fail.
2. Implement the switch form in `adminAccountsPage` (per row: a form posting `active` = `off` when the account is on, `on` when it is off, to `/admin/accounts/<id>/active`) and the route: admin check first; `fields.active` must be the string `on` or `off`, else 400 `invalid_input` before any change; the id read the way the other `:id` routes do (see `src/http/router.ts`); `setAccountActive`; redirect `/admin/accounts`.
3. Run `bash scripts/test.sh`; expected: passes. Commit: `Admin switch form on the accounts page (issue-50)`.

### 4d: the staff-session test

1. Update `test/staff-session.test.ts`. This is the failing-first step: the test fails once the new routes exist, until it is changed.
   - GET comparison: exempt `GET /admin/accounts` (admin 200, staff 403). Before comparing, remove the Accounts link markup from the admin text, so every other page still has to match.
   - The staff 401/403 check: exempt any path starting with `/admin/accounts`, in addition to `POST /api/accounts`.
2. Run `bash scripts/test.sh`; expected: passes. Commit: `Staff-session test exempts the admin accounts page (issue-50)`.

## Task 5: docs

Criterion 17.

1. Failing test in `test/admin-accounts.test.ts`: `docs/api.md` has a section that mentions `/admin/accounts`, `POST /admin/accounts/:id/active`, `wrong_credentials` for an account that is off, and the `not_allowed` answer for staff and customers; `README.md`'s accounts paragraph says admins manage accounts in the browser and can switch them off and on. Run `bash scripts/test.sh`; expected: fails.
2. Implement: `docs/api.md`, a section under `## Accounts` for the page and its two form posts (access rule, `active` values `on` and `off`, `wrong_credentials` for an account that is off, `not_allowed` answers). Keep the existing `GET /api/me` and `POST /api/accounts` entries and their Errors rows, which `test/accounts.test.ts` checks. `README.md`: the accounts paragraph gets the browser sentence.
3. Run `bash scripts/test.sh`; expected: passes.
4. Commit: `Document the admin accounts page (issue-50)`.

## Task 6: the whole change

1. Run `bash scripts/test.sh`; expected: passes, including the invoice service tests.
2. Run `npm run build`; expected: passes.
3. Check `git status`: only the intended files are changed; nothing under `zforge-work/` is committed.

## Coverage of the acceptance criteria

1 list: Task 4a. 2 access for admin only: Task 4a. 3 add form: Task 4b. 4 same answers as `POST /api/accounts`: Task 4b. 5 switch on and off: Tasks 3 and 4c. 6 wrong_credentials for an account that is off: Task 2. 7 sessions stop on the next request: Task 2. 8 switching on does not revive sessions: Task 3. 9 self switch refused: Tasks 3 and 4c. 10 unknown id 404: Tasks 3 and 4c. 11 migration default true: Task 1. 12 switch form `invalid_input`: Task 4c. 13 staff or customer 403 before the field check: Tasks 4b and 4c. 14 caller lost admin under the lock: Task 3. 15 link for admins only: Task 4a. 16 signed-out request gets the sign-in answer: Tasks 4a, 4b, 4c. 17 docs: Task 5.

## Risks the build must check

- Existing route-enumeration tests (`test/access-*.test.ts`, `test/helpers/access.ts`) build from `buildRoutes()`; they may need a change to cover the three new routes. Any such change is made in the task that needs it, with a failing test first, and keeps the spec's rules (no route becomes customer-allowed). If a change to these files would go beyond what the spec names, the build stops at that point and the PR gets a comment instead of the change.
- `INSERT ... SELECT ... FOR SHARE` runs against PostgreSQL 16; the race case must be shown by a test: a session cannot be created during a switch-off.
- `createSession` keeps its `string` return; only `signIn` uses `createSessionIfActive`.
