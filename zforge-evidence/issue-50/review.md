# Review of issue-50 (verify stage, PR 77)

Diff reviewed: `git diff main...HEAD` (30 files; source under `src/accounts`, `src/web/layout.ts`, migration `016_account_active.sql`, tests, docs).

## Spec compliance

- AC1 list page without password or hash: `listAccounts` selects no `password_hash`; `adminAccountsPage` renders email, role, customer, on/off only. Met.
- AC2 admin only, 403 `not_allowed` for staff and customer on `GET /admin/accounts`: route check in `routes.ts`. Met.
- AC3 add form, redirect to list: `POST /admin/accounts` calls `createAccountAs` and redirects. Met.
- AC4 same answers as `POST /api/accounts`: the same service call, with `formCustomerId` only turning a blank field into `undefined`; a filled id for admin or staff is passed on and refused by the service. Met.
- AC5 switch on and off, redirect: `POST /admin/accounts/:id/active`. Met.
- AC6 switched-off account refused with `wrong_credentials`: `signIn` checks `account.active` in the same branch as the password. Met.
- AC7 session of a switched-off account refused on next request: `findSessionAccount` filters `accounts.active`, and the switch-off deletes sessions in the same transaction. Met.
- AC8 earlier sessions stay dead after switch-on: the delete runs on switch-off; the switch-on does not restore rows. Met.
- AC9 self-switch refused, 403: `setAccountActive` checks `id === caller.id`. Met.
- AC10 unknown id gives 404 and changes nothing: `SELECT ... FOR UPDATE` then `notFound`. Met.
- AC11 migration default true: `016_account_active.sql`. Met.
- AC12 missing or invalid `active` gives 400: the route checks `on`/`off` before calling the service. Met.
- AC13 staff or customer refused before field checks on all three routes: role check is the first statement in each handler. Met.
- AC14 caller no longer an active admin under the lock gives 403: re-check after `ACTIVE_ADMINS_LOCK`. Met.
- AC15 "Accounts" link for admins only: `navigation()` in `layout.ts`. Met.
- AC16 signed-out requests get the existing sign-in answer: the gate in `app.ts` is unchanged and the new routes are not in `OPEN_ROUTES`. Met.
- AC17 docs: `docs/api.md` and the README paragraph are changed. Met.

## Correctness

- Concurrency: switches take `SWITCH_LOCK`, then the active admin rows in `ORDER BY id`, so two switches cannot deadlock or leave zero active admins. `createAccountAs` share-locks the caller row, so a switch-off waits for an in-flight add. `createSession` inserts with `FOR SHARE` and refuses a switched-off account. The tests named in the run output cover these paths.
- `signIn` logs the same `wrong credentials` line for the refusal raised by `createSession`, so the log does not reveal the race.
- No dead code was found in the diff. `ACCOUNTS_LOCK` is still used by the existing migration path.

## Code quality (nits, not fixed, left open)

- `adminAccountsPage(accounts, viewerId)` takes a second argument that the spec's design did not name. It is used to hide the switch form on the viewer's own row, which is correct. Left as is.
- `layout.ts`: the conditional `Accounts` link is inserted with leading whitespace inside the template. The output is harmless. Left as is.
- Some long lines in `store.ts` and `service.ts` exceed the usual width. Cosmetic. Left as is.

## Result

No blocking finding. No code was changed in this stage, so nothing needed a commit. Open items are the three nits above.
