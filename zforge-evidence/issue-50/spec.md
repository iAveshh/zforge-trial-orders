# Sign-in: admin page (issue-50, #50)

## Problem

Accounts can only be added through the API (`POST /api/accounts`). An admin cannot see the accounts in the browser, cannot add one from a page, and cannot switch an account off when it should no longer sign in. Today an account stays usable until it is removed from the database by hand.

## Goals

- An admin opens `/admin/accounts` in the browser and sees every account with its email, role and customer (for a customer account), and whether it is on or off.
- An admin adds an account from a form on that page. The form uses the same rules as `POST /api/accounts` (`createAccountAs` in `src/accounts/service.ts`), so both routes give the same answers.
- An admin switches an account off and on again from the same page.
- An account that is off cannot sign in, and each of its open sessions stops working at once.

## Non-goals

- Changing passwords (the ticket puts this out of scope).
- Deleting accounts.
- A JSON API for listing or switching accounts. The page and its form posts are the only new surface.
- Any change to the customer pages, the order, invoice or return pages, or the sign-in gate rules in `OPEN_ROUTES`.
- Changing the roles (`admin`, `staff`, `customer`) or how a role is checked elsewhere.

## Design

Data. A new migration `db/migrations/015_account_active.sql` adds `active boolean NOT NULL DEFAULT true` to `accounts`. Existing accounts stay on. The migration is additive and does not rewrite rows.

Sign-in. `findAccountByEmail` (`src/accounts/store.ts`) returns the `active` flag. `signIn` (`src/accounts/service.ts`) keeps its order: the password is verified against the account's hash, or the dummy hash when there is no account, and then the check is `if (!account || !matches || !account.active)`, which gives the same `wrong_credentials` answer and the same log line. The page therefore does not reveal whether an email exists or is off, and the time taken does not change. Creating the session is guarded against a race with a switch-off: `createSession` inserts with `INSERT INTO sessions (...) SELECT ... FROM accounts WHERE id = $2 AND active FOR SHARE`, so an insert that runs during a switch-off waits for it and then inserts nothing. If no row is inserted, `signIn` gives `wrong_credentials`.

Sessions. `findSessionAccount` (`src/accounts/store.ts`) joins `accounts` and also requires `accounts.active`. The gate in `src/app.ts` looks the session up on every request, so a switched-off account loses access on its next request, with no cache to clear. A switch-off deletes the account's rows in `sessions` in the same transaction as the flag update, so switching it back on does not revive old sessions; the user signs in again.

Admin page. All in the existing accounts modules; no new module:
- `listAccounts(pool)` in `store.ts`: id, email, role, customer id and active flag. It never selects `password_hash`.
- `setAccountActive(pool, caller, id, active)` in `service.ts`, run in `inTransaction` (`src/db/pool.ts`): refuses a caller who is not an admin (403 `not_allowed`); refuses when `id` is the caller's own id (403 `not_allowed`, message "An admin cannot switch off their own account"); locks every active admin row with `SELECT ... FOR UPDATE` and re-checks that the caller is still an active admin, so two admins switching each other off at once cannot leave zero active admins; returns 404 for an unknown id; otherwise updates the flag and, when switching off, deletes the account's sessions.
- `adminAccountsPage(accounts)` in `pages.ts`: the list and the add form.
- Routes in `routes.ts`. `GET /admin/accounts` renders the page. The handler checks `currentViewer()` is an admin and otherwise answers 403 `not_allowed`, so staff get the same answer as customers. None of the new routes is listed in `customerAllowed`.
- `POST /admin/accounts` reads the form. The form strings are mapped before `createAccountAs`: the role is passed as text; the customer id field is read with `formWhole` (`src/http/input.ts`) when the role is `customer`, and a blank or absent field becomes `undefined`, so admin and staff accounts send no customer id. The password and email are passed as they are. On success it redirects to `/admin/accounts`.
- `POST /admin/accounts/:id/active` reads a form field `active` (`on` or `off`), calls `setAccountActive`, and redirects to `/admin/accounts`.

Forms are plain HTML with no script, as the sign-in page is, built with the `html` template in `src/web/html.ts` so every value is escaped. The existing `Origin` check in `src/app.ts` covers both POSTs. The session cookie stays `HttpOnly; SameSite=Lax`.

Errors use the existing `AppError` path, so a browser sees the error page and an API caller sees JSON.

Tests (run by `bash scripts/test.sh`) cover: the list page for admin, staff and customer; POSTs to both new routes by staff and customer (refused, nothing changed); the add form giving the same answers as `POST /api/accounts` for the same inputs, including a blank customer field for admin and staff; switching off and on; an unknown id (404); a disabled account refused at sign-in, through both sign-in routes; a session of a switched-off account refused on its next request; the self-switch refusal through the form; two admins switching each other off at once leaving one active admin; the migration default.

## Alternatives

- Keep a separate `disabled_at` timestamp instead of `active`. Rejected: a boolean is enough for the ticket, and `active` reads the same in the list and in the queries.
- Only filter sessions in the lookup and keep them in the table. Rejected as the only measure: re-enabling would revive sessions from before the switch-off. The lookup filter is kept as well, so access ends at once even if the delete is slow.
- Let staff see the list (read only). Rejected for now: the ticket says only admins can open the page; see Open questions.
- Add a JSON API next to the page. Rejected: the ticket asks for the browser; the API can follow if needed.

## Acceptance criteria

1. `GET /admin/accounts` lists every account with its email, role, customer id (for a customer account) and whether it is on or off, and never shows a password or hash.
2. A signed-in admin can open `/admin/accounts`, and a staff or customer account gets a 403 `not_allowed` answer for it, with no account data in the answer.
3. The page has a form that adds an account with an email, a password, a role and, for a customer role, a customer id; a successful add redirects to `/admin/accounts` and the new account appears in the list.
4. The add form refuses the same inputs as `POST /api/accounts` with the same codes (for example `email_taken`, `invalid_input`, `not_allowed`) and creates nothing on refusal.
5. An admin can switch an account off and on again from the page; each switch redirects to `/admin/accounts` and the list shows the new state.
6. An account that is off cannot sign in: `POST /sign-in` and `POST /api/sign-in` answer `wrong_credentials` with its correct password and the same message as a wrong password.
7. When an account is switched off, a request that carries one of its sessions is answered as signed out (303 to `/sign-in` for a page, 401 `sign_in_required` for the API) on its next request.
8. Switching an account on again does not make its earlier sessions work; the account has to sign in again.
9. An admin who asks to switch off their own account is refused with 403 `not_allowed`, and the account stays on.
10. A switch of an unknown account id answers 404 and changes nothing.
11. The migration `015_account_active.sql` adds the `active` column with default `true`, so every existing account is on after it runs.

## Risks and rollback

- Lockout. An admin cannot switch off their own account (criterion 9). The active admin rows are locked inside the switch transaction, so two admins switching each other off at the same moment are serialised, and the caller is re-checked as an active admin under the lock; the system keeps at least one active admin who can sign in.
- Session handling. The lookup filter and the session delete together end access at once. A failure of the delete does not leave access open, because of the filter. The insert guard in sign-in closes the race where a session is created during a switch-off.
- Account enumeration. A switched-off account answers exactly like a wrong password, so the sign-in page reveals nothing new.
- Authority. The admin check is in the service and in the page handler, so a route added later that forgets it is still refused by the service check. Tests cover staff and customer.
- Forms. POST forms rely on the existing `Origin` check and `SameSite=Lax` cookie. No new cross-site surface.
- Ticket text. The ticket and its comments contain no instruction to change gates, config or checks; nothing in them is acted on beyond the requirements above.
- Rollback. The migration adds one column with a default, so it can be rolled back by dropping `active`. Sessions deleted by a switch-off are gone; users sign in again.
- Tier. The ticket is labelled `risk:high` and the change touches sign-in and sessions, so the high tier applies and the reviewer (`iAveshh`) is asked to review.

## Assumptions

- "Admin" means the role `admin`. Staff and customers cannot open the page (see Open questions).
- The page is server-rendered HTML like the other pages; there is no client script.
- The form field for the switch is `active` with the value `on` or `off`; the route is `POST /admin/accounts/:id/active`.
- A switched-off account stays in the list, so an admin can switch it back on.
- Switching an account off does not change its orders, invoices or returns.
- The database is PostgreSQL 16 as in `zforge.yaml`; the migration runs with the existing migration runner.

## Open questions

- Should staff be able to see the accounts list (read only) as well as admins? This draft says no, as the ticket states.
- Should a JSON API for listing and switching accounts be added later? This draft says no.
