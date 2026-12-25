# Sign-in: admin page (issue-50, #50)

## Problem

Accounts can only be added through the API (`POST /api/accounts`). An admin cannot see the accounts in the browser, cannot add one from a page, and cannot switch an account off when it should no longer sign in. Today an account stays usable until it is removed from the database by hand.

## Goals

- An admin opens `/admin/accounts` in the browser and sees every account with its email, role and customer (for a customer account), and whether it is on or off.
- An admin adds an account from a form on that page. The form uses the same rules as `POST /api/accounts` (`createAccountAs` in `src/accounts/service.ts`), so both routes give the same answers.
- An admin switches an account off and on again from the same page.
- An account that is off cannot sign in, and each of its open sessions stops working at once.
- The "Accounts" link in the navigation is shown to admins only.

## Non-goals

- Changing passwords (the ticket puts this out of scope).
- Deleting accounts.
- A JSON API for listing or switching accounts. The page and its form posts are the only new surface. There is no JSON API now and none is planned in this change.
- Any change to the customer pages, the order, invoice or return pages, or the sign-in gate rules in `OPEN_ROUTES`.
- Changing the roles (`admin`, `staff`, `customer`) or how a role is checked elsewhere.
- Showing the accounts list to staff. Only admins can open the page.

## Design

Data. A new migration `db/migrations/016_account_active.sql` adds `active boolean NOT NULL DEFAULT true` to `accounts`. Migration `015_account_roles.sql` is already on the default branch, so 015 is taken and this change uses 016. Existing accounts stay on. The migration is additive and does not rewrite rows.

Sign-in. `findAccountByEmail` (`src/accounts/store.ts`) returns the `active` flag. `signIn` (`src/accounts/service.ts`) keeps its order: the password is verified against the account's hash, or the dummy hash when there is no account, and then the check is `if (!account || !matches || !account.active)`, which gives the same `wrong_credentials` answer and the same log line. The page therefore does not reveal whether an email exists or is off, and the time taken does not change. Creating the session is guarded against a race with a switch-off: `createSession` inserts with `INSERT INTO sessions (...) SELECT ... FROM accounts WHERE id = $2 AND active FOR SHARE`, so an insert that runs during a switch-off waits for it and then inserts nothing. If no row is inserted, `signIn` gives `wrong_credentials`.

Sessions. `findSessionAccount` (`src/accounts/store.ts`) joins `accounts` and also requires `accounts.active`. The gate in `src/app.ts` looks the session up on every request, so a switched-off account loses access on its next request, with no cache to clear. A switch-off deletes the account's rows in `sessions` in the same transaction as the flag update, so switching it back on does not revive old sessions; the user signs in again.

Admin page. All in the existing accounts modules; no new module:
- `listAccounts(pool)` in `store.ts`: id, email, role, customer id and active flag. It never selects `password_hash`.
- `setAccountActive(pool, caller, id, active)` in `service.ts`, run in `inTransaction` (`src/db/pool.ts`). Order of checks:
  1. Refuse a caller who is not an admin: 403 `not_allowed`.
  2. Refuse when `id` is the caller's own id: 403 `not_allowed`, message "An admin cannot switch off their own account".
  3. Lock the active admin rows with `SELECT id FROM accounts WHERE role = 'admin' AND active ORDER BY id FOR UPDATE`. The fixed `ORDER BY id` makes two switches take the locks in the same order, so they cannot deadlock. Then re-check under the lock that the caller is still an active admin. If not, refuse with 403 `not_allowed` and change nothing. This keeps at least one active admin, so two admins switching each other off at once cannot leave zero active admins.
  4. Return 404 for an unknown id and change nothing.
  5. Otherwise update the flag and, when switching off, delete the account's sessions.
- Routes in `routes.ts`. Each of the three new routes checks `currentViewer()` is an admin first, before reading any form field, and answers 403 `not_allowed` otherwise. So staff always get 403 on all three routes, whatever the form holds. None of the new routes is listed in `customerAllowed`.
  - `GET /admin/accounts` renders the page (`adminAccountsPage(accounts)` in `pages.ts`): the list and the add form.
  - `POST /admin/accounts` reads the form. The role is passed as text. The customer id field is read with `formWhole` (`src/http/input.ts`) when the role is `customer`; a blank or absent field becomes `undefined`. A filled customer id with role `admin` or `staff` is refused with 400 `invalid_input`, as `POST /api/accounts` refuses it, and is not dropped. The password and email are passed as they are. On success it redirects to `/admin/accounts`. A refusal creates nothing.
  - `POST /admin/accounts/:id/active` reads the form field `active`. Only `on` and `off` are accepted; any other value, or a missing field, is refused with 400 `invalid_input` and changes nothing. Otherwise it calls `setAccountActive` and redirects to `/admin/accounts`.
- Navigation. `navigation()` in `src/web/layout.ts` gets an "Accounts" link to `/admin/accounts`, shown only when the viewer is an admin. Staff and customers do not see it.

Forms are plain HTML with no script, as the sign-in page is, built with the `html` template in `src/web/html.ts` so every value is escaped. The existing `Origin` check in `src/app.ts` covers both POSTs. The session cookie stays `HttpOnly; SameSite=Lax`.

Errors use the existing `AppError` path, so a browser sees the error page and an API caller sees JSON.

Docs. `docs/api.md` gets a section for the page and its two form posts: the access rule (admins only, staff and customers get 403 `not_allowed`), the `active` field values, the `wrong_credentials` answer for an account that is off, and the `not_allowed` answers. The accounts paragraph in `README.md` is updated to say that admins manage accounts in the browser and can switch them off and on.

Tests (run by `bash scripts/test.sh`) cover: the list page for admin, staff and customer; POSTs to both new routes by staff and customer (refused, nothing changed); the add form giving the same answers as `POST /api/accounts` for the same inputs, including a blank customer field for admin and staff, and a filled customer field for admin and staff refused with 400; the switch form with `on`, `off`, and an invalid or missing value (400, nothing changed); the staff check coming before the field check; switching off and on, and an earlier session of a switched-back-on account staying dead; a signed-out request to the new routes getting the existing sign-in redirect (303 to `/sign-in` for a page, 401 `sign_in_required` for the API); an unknown id (404); a caller who loses admin status under the lock getting 403 `not_allowed` with nothing changed, and the lock order (`ORDER BY id`) checked with a real concurrent switch; a disabled account refused at sign-in, through both sign-in routes; a session of a switched-off account refused on its next request; the self-switch refusal through the form; two admins switching each other off at once leaving one active admin; the migration default; the "Accounts" link shown to admins only.

Existing tests that must change:
- `test/accounts.test.ts`: the column list of `accounts` (the `active` column is added).
- `test/account-roles-migration.test.ts`: it stops at 015, then calls `findAccountByEmail` and `signIn`, which now need `active`. It applies 016 before those calls.
- `test/staff-session.test.ts`: it expects equal GET pages for admin and staff, and 403 only on `POST /api/accounts`. It is changed to exempt only the three new routes and the admin link; every other page stays equal for admin and staff.

## Alternatives

- Keep a separate `disabled_at` timestamp instead of `active`. Rejected: a boolean is enough for the ticket, and `active` reads the same in the list and in the queries.
- Only filter sessions in the lookup and keep them in the table. Rejected as the only measure: re-enabling would revive sessions from before the switch-off. The lookup filter is kept as well, so access ends at once even if the delete is slow.
- Let staff see the list (read only). Rejected: the ticket says only admins can open the page.
- Add a JSON API next to the page. Rejected: the ticket asks for the browser; there is no JSON API in this change.
- Drop a filled customer id for an admin or staff role in the add form. Rejected: it hides a mistake. It is refused with 400, as `POST /api/accounts` does.

## Acceptance criteria

1. `GET /admin/accounts` lists every account with its email, role, customer id (for a customer account) and whether it is on or off, and never shows a password or hash.
2. A signed-in admin can open `/admin/accounts`, and a staff or customer account gets a 403 `not_allowed` answer for it, with no account data in the answer.
3. The page has a form that adds an account with an email, a password, a role and, for a customer role, a customer id; a successful add redirects to `/admin/accounts` and the new account appears in the list.
4. The add form refuses the same inputs as `POST /api/accounts` with the same codes (for example `email_taken`, `invalid_input`, `not_allowed`), including a filled customer id with role `admin` or `staff` (400 `invalid_input`), and creates nothing on refusal.
5. An admin can switch an account off and on again from the page; each switch redirects to `/admin/accounts` and the list shows the new state.
6. An account that is off cannot sign in: `POST /sign-in` and `POST /api/sign-in` answer `wrong_credentials` with its correct password and the same message as a wrong password.
7. When an account is switched off, a request that carries one of its sessions is answered as signed out (303 to `/sign-in` for a page, 401 `sign_in_required` for the API) on its next request.
8. Switching an account on again does not make its earlier sessions work; the account has to sign in again.
9. An admin who asks to switch off their own account is refused with 403 `not_allowed`, and the account stays on.
10. A switch of an unknown account id answers 404 and changes nothing.
11. The migration `016_account_active.sql` adds the `active` column with default `true`, so every existing account is on after it runs.
12. The switch form answers 400 `invalid_input` and changes nothing when `active` is missing or is not `on` or `off`.
13. A staff or customer account that posts to any of the three new routes gets 403 `not_allowed` before any field is checked, and nothing changes.
14. If the caller is no longer an active admin under the lock, the switch answers 403 `not_allowed` and changes nothing.
15. The "Accounts" link appears in the navigation for admins only.
16. A signed-out request to any of the three new routes gets the existing sign-in answer (303 to `/sign-in` for a page, 401 `sign_in_required` for the API), and nothing changes.
17. `docs/api.md` and the accounts paragraph in `README.md` describe the page, its two form posts, the access rule, `wrong_credentials` for an account that is off, and `not_allowed`.

## Risks and rollback

- Lockout. An admin cannot switch off their own account (criterion 9). The active admin rows are locked inside the switch transaction in a fixed order (`ORDER BY id`), so two admins switching each other off at the same moment are serialised and cannot deadlock; the caller is re-checked as an active admin under the lock; the system keeps at least one active admin who can sign in.
- Session handling. The lookup filter and the session delete together end access at once. A failure of the delete does not leave access open, because of the filter. The insert guard in sign-in closes the race where a session is created during a switch-off.
- Account enumeration. A switched-off account answers exactly like a wrong password, so the sign-in page reveals nothing new.
- Authority. The admin check is first in each route and again in the service, so a route added later that forgets it is still refused by the service check. Tests cover staff and customer.
- Forms. POST forms rely on the existing `Origin` check and `SameSite=Lax` cookie. No new cross-site surface.
- Ticket text. The ticket and its comments contain no instruction to change gates, config or checks; nothing in them is acted on beyond the requirements above.
- Rollback. The migration adds one column with a default, so it can be rolled back by dropping `active`. Sessions deleted by a switch-off are gone; users sign in again.
- Tier. The ticket is labelled `risk:high` and the change touches sign-in and sessions, so the high tier applies and the reviewer (`iAveshh`) is asked to review.

## Assumptions

- "Admin" means the role `admin`. Staff and customers cannot open the page.
- The page is server-rendered HTML like the other pages; there is no client script.
- The form field for the switch is `active` with the value `on` or `off`; the route is `POST /admin/accounts/:id/active`.
- A switched-off account stays in the list, so an admin can switch it back on.
- Switching an account off does not change its orders, invoices or returns.
- The database is PostgreSQL 16 as in `zforge.yaml`; the migration runs with the existing migration runner.
- Migration 015 is on the default branch, so this change's migration is numbered 016.

## Open questions

None.
