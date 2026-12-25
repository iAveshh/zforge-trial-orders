# Review

Reviewed `git diff main...HEAD` (30 files, 2056 insertions, 30 deletions) against `zforge-evidence/issue-50/spec.md` and `plan.md`. The source change is `db/migrations/016_account_active.sql`, `src/accounts/{access,pages,routes,service,store}.ts`, `src/web/layout.ts`, `docs/api.md`, `README.md`, and the tests.

## Spec compliance

Each acceptance criterion was checked against the code path and the test file that covers it.

- AC1 list page: `listAccounts` selects id, email, role, customer_id, active and never the hash. Covered by `test/admin-accounts.test.ts`.
- AC2 admin only: `GET /admin/accounts` and both POSTs check `account?.role !== 'admin'` and answer 403 `not_allowed`. Covered.
- AC3 add form: redirects to `/admin/accounts` on success. Covered.
- AC4 same answers as `POST /api/accounts`: the form calls `createAccountAs` with the same input. A filled customer id for admin or staff is passed through `formWhole` and refused by the service with 400 `invalid_input`. Covered.
- AC5 switch on/off: `setAccountActive` updates the flag and redirects. Covered.
- AC6 off account cannot sign in: `signIn` checks `!account.active` with the same `wrong_credentials` error. `createSession` guards the race with `FOR SHARE`. Covered.
- AC7 open session stops at next request: `findSessionAccount` filters `accounts.active`, and switch-off deletes the sessions in the same transaction. Covered.
- AC8 switch-on does not revive sessions: the switch-off delete removes the rows. Covered.
- AC9 self-switch refused: checked in `setAccountActive` before the lock. Covered.
- AC10 unknown id is 404: `SELECT ... FOR UPDATE` on the target, then `notFound`. Covered.
- AC11 migration default true: `016_account_active.sql` adds `boolean NOT NULL DEFAULT true`. Covered by `test/account-roles-migration.test.ts` and the migration tests.
- AC12 invalid or missing `active`: the route throws `invalid` before the service call. Covered.
- AC13 staff or customer refused before field checks: the role check is the first line of each route. Covered.
- AC14 caller no longer active admin under the lock: `ACTIVE_ADMINS_LOCK` is re-checked with `admins.some`. Covered.
- AC15 link for admins only: `navigation()` adds the link only when `viewer?.role === 'admin'`. Covered by the link test.
- AC16 signed-out request: `app.ts` returns 303 for pages and 401 `sign_in_required` for the API before the route runs. Covered.
- AC17 docs: `docs/api.md` and `README.md` describe the page, its posts, the access rule, `wrong_credentials` for an off account, and `not_allowed`. Checked by reading the diff.

## Correctness

- The lock order is `ORDER BY id` on active admins, taken before the target row, so two switches take locks in the same order and cannot deadlock.
- The `createSession` insert with `SELECT ... WHERE active FOR SHARE` returns zero rows during a switch-off, and `signIn` then answers `wrong_credentials`.
- The `signIn` catch block re-logs `wrong credentials` only for an `AppError` with that code, and rethrows everything else.
- `formCustomerId` leaves a blank field as `undefined`, which matches the API.
- No defects found. No dead code was found in the new modules.

## Code quality

- The `ViewerAccount.active` field is always true for a live session. The comment says so, so no extra check is needed.
- The `navigation()` link keeps the staff whitespace unchanged, as the comment says.

## Findings

- f-1 (low, `src/accounts/pages.ts`): the admin's own row offered a switch-off that the server always refuses. Fixed in commit 11704d2 (review f-1): `adminAccountsPage` takes the viewer's id and renders no switch form on the viewer's own row. The server-side refusal is unchanged. The fix is committed; the AI-review record in `ai-review.json` still lists f-1 as open because it predates the fix.
- No new findings in this verify pass. Nothing was changed in this run.

## AI-review gate (for the human reviewer)

`ai-review.json` shows `green: false` for one reason: the reviewer could not check acceptance criteria 1-10, 12-15 without an admin session, and marked them unverified. Their code paths and the trusted tests named in that record were read and passed in this run's test output. A person still needs to check these criteria, or to accept the review with the override label. This review does not clear that gate.
