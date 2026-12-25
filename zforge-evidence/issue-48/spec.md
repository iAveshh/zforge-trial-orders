# Sign-in: roles (issue-48, #48)

## Problem

Every account is the same. Accounts and sign-in exist (`POST /api/sign-in`, the `/sign-in` page, the `accounts` and `sessions` tables from migration 014), but an account has no role and is not tied to a customer, so the application cannot tell an admin from a customer. `POST /api/accounts` does not exist yet, and there is no `GET /api/me`.

## Goals

- Each account has exactly one role: `admin`, `staff` or `customer`.
- A `customer` account belongs to exactly one customer (`customerId`). Admin and staff accounts belong to no customer.
- The first account created is an admin, and accounts that exist when the migration runs become admins.
- `GET /api/me` returns the `email`, `role` and `customerId` of the signed-in account, to any signed-in account.
- Only an admin can add accounts through `POST /api/accounts`.

## Non-goals

- What each role may do with orders, invoices, returns, warehouses or prices. The ticket puts this out of scope; no existing route is restricted by role or by session in this change. Existing routes need no session, as they do today.
- Changing the sign-in or sign-out flow, password rules or session lifetime.
- Editing or deleting accounts, changing a role after creation, or a UI for account management. Only the API in this change.
- Role-based access on the existing `/sign-in` page.
- Dropping the new columns. That needs a later migration and is not part of this change (see Risks and rollback).

## Design

Data (new migration `db/migrations/015_account_roles.sql`):

- `ALTER TABLE accounts ADD COLUMN role text NOT NULL DEFAULT 'admin'`, then `ALTER COLUMN role DROP DEFAULT`. The default fills existing rows with `admin`; the drop means every new row must name a role. The migration runs on a non-empty table.
- A check constraint `role IN ('admin', 'staff', 'customer')`.
- `ADD COLUMN customer_id integer NULL REFERENCES customers(id)`, matching the type of `orders.customer_id`.
- A check constraint `(role = 'customer' AND customer_id IS NOT NULL) OR (role <> 'customer' AND customer_id IS NULL)`, so the database enforces the rule and not only the code.
- The migration file is never edited after it is applied; the migrator refuses to start when the file of an applied migration is missing.

Code:

- `src/accounts/store.ts`: `createAccount` takes the role and `customerId`. `findSessionAccount` also returns `role` and `customerId`, so `GET /api/me` needs one query. The insert maps a `DatabaseError` with code `23505` and constraint `accounts_email_lower_key` to the `email_taken` error, as `src/warehouses/store.ts` does for its name index, so a race between two requests cannot reach the client as a 500.
- `src/accounts/service.ts`: `ensureFirstAccount` creates the first account with role `admin`.
- A new route `GET /api/me` in `src/accounts/routes.ts`. With no live session it answers 401 `sign_in_required`. With a session it answers 200 with `{ email, role, customerId }`, where `customerId` is `null` for admin and staff. Every signed-in account may call it. It reads no body.
- A new route `POST /api/accounts` in `src/accounts/routes.ts`. The request is checked in this order:
  1. Origin: a foreign `Origin` gets 403 `foreign_origin`. This is already applied to every POST by `src/app.ts`, which is not changed.
  2. Body: `src/app.ts` reads and parses every POST body before the handler runs. A body over 102,400 bytes (100 × 1024) gets 413 `too_large`. A body that is not valid JSON, or not a JSON object, gets 400 `invalid_input`. An empty body counts as no fields. So these answers come before any 401 or 403.
  3. No live session: 401 `sign_in_required`.
  4. Live session whose account is not an admin: 403 `not_allowed`.
  5. Fields, in the service layer: 400 `invalid_input` for a missing or unknown `role`; for role `customer`, a `customerId` that is missing or `null`, or that is not a whole number from 1 to `MAX_ID` (`src/http/input.ts`), or that names no customer; for role `admin` or `staff`, any `customerId` other than missing or `null`; and a bad email or password. The customer is checked to exist before the insert, so an unknown customer is never a database error.
  6. Email already in use (case-insensitive, as the unique index `accounts_email_lower_key` is): 409 `email_taken`.
  7. Success: 201 with `{ id, email, role, customerId }`. The password and its hash are never returned or logged.
- Input limits are the same as for `signIn`: the email is trimmed first; it must not be empty, must be at most 254 characters and must not contain a zero byte; the password must not be empty and must be at most 1024 characters. These checks are in `wellFormed` in `src/accounts/service.ts`; if that helper is private, export it. `POST /api/accounts` reuses it and maps its failure to 400 `invalid_input` (on `signIn` the same failure is 401), so the rules are not copied.
- The password is hashed with the existing `hashPassword`, as `ensureFirstAccount` does.
- Role checks live in the service layer, so the same rules apply whatever calls it.

Docs:

- `docs/api.md` gets entries for `GET /api/me` and `POST /api/accounts`. The Errors table gets rows for `sign_in_required` (401), `not_allowed` (403) and `email_taken` (409), and the new endpoints are added to the "Calls" column of the rows that apply (`sign_in_required`, `invalid_input`, `too_large`, `foreign_origin`).
- `docs/api.md` (the sentence that says no route requires a session yet) and `README.md` (line 5) are updated: the two new routes, `GET /api/me` and `POST /api/accounts`, require a session; no other API route does yet, and anyone who can reach the application can still use the other routes.

Tests (written first, in `test/accounts.test.ts` and a new `test/me.test.ts` if needed): each acceptance criterion below has a test; the migration is tested on a database that already holds an account; the concurrent-email case is tested with two calls sent at the same time.

## Alternatives

- Role as a separate table (`roles` or `account_roles`): more flexible for later roles, but the ticket has three fixed roles and a check constraint is enough. Rejected for now.
- Store `customerId` for all accounts, nullable, and check only in code: rejected, because the database check is cheap and prevents bad rows from other writers.
- Restrict `GET /api/me` and `POST /api/accounts` by role in a generic middleware: rejected, the ticket asks for two endpoints only and no other route is restricted.
- Check `customerId` only through the database foreign key: rejected, because an unknown customer would then reach the client as a database error instead of 400 `invalid_input`.

## Acceptance criteria

1. An account is `admin`, `staff` or `customer`. An admin's `POST /api/accounts` with a well-formed body and any other role, or a missing role, returns 400 `invalid_input` and creates nothing. The first account created (by `ADMIN_EMAIL` and `ADMIN_PASSWORD` at start-up, when no account exists) is an admin.
2. An admin's `POST /api/accounts` creates a `customer` account only with a `customerId` that is a whole number from 1 to `MAX_ID` and names an existing customer. With a well-formed body, a missing or `null` `customerId`, a value that is not such a whole number, or the id of no customer returns 400 `invalid_input` and creates nothing. No database error reaches the client.
3. An admin's `POST /api/accounts` creates an admin or staff account with `customerId` missing or `null`. Any other `customerId` on an admin or staff account returns 400 `invalid_input` and creates nothing.
4. `GET /api/me` with a live session returns `email`, `role` and `customerId` of the signed-in account with status 200; `customerId` is `null` for admin and staff accounts. A signed-in account of any role may call it. Without a live session it returns 401 `sign_in_required`.
5. `POST /api/accounts` with `{ "email", "password", "role", "customerId" }` by an admin creates the account and returns 201 with `id`, `email`, `role` and `customerId`. The password is not in the response or the logs.
6. `POST /api/accounts` by a signed-in account that is not an admin (`staff` or `customer`), with a well-formed JSON object body, returns 403 `not_allowed` and creates nothing, whatever the fields are.
7. `POST /api/accounts` without a live session, with a well-formed JSON object body, returns 401 `sign_in_required` and creates nothing, whatever the fields are.
8. For `POST /api/accounts`, a body that is not valid JSON, not a JSON object or over 102,400 bytes returns 400 or 413 even for a caller without a session or a non-admin caller. A request that passes those checks and has invalid fields returns 401 or 403 for a caller without an admin session, not 400.
9. `POST /api/accounts` with an email already in use (any letter case) returns 409 `email_taken` and creates nothing. When two requests with the same new email are sent at the same time, one returns 201, the other 409 `email_taken`, and exactly one account exists.
10. The database refuses a `customer` account without a `customer_id`, and an admin or staff account with one (tested with direct inserts).
11. After the migration, every account that existed before it has role `admin` and no `customer_id`, and sign-in still works for it.
12. The email and password limits of `signIn` apply to an admin's `POST /api/accounts`. A value outside them returns 400 `invalid_input` and creates nothing.
13. The Errors table in `docs/api.md` lists `sign_in_required`, `not_allowed` and `email_taken`. `README.md` and `docs/api.md` say that only `GET /api/me` and `POST /api/accounts` require a session.

## Risks and rollback

- Migration on existing data: the add-with-default-then-drop approach runs on a non-empty table; the test in criterion 11 covers it.
- Rollback is not a plain revert. The migrator only goes forward and refuses to start when the file of an applied migration is missing, so migration `015_account_roles.sql` stays in the repository when this change is reverted. The older code then still signs people in, because sign-in does not read `role`. But it cannot create any account: the old insert does not set `role`, which has no default, so the insert fails. Its only creation path, `ensureFirstAccount`, runs on an empty table, so a first account can no longer be created there either. Removing the two routes is the code rollback.
- Dropping the `role` and `customer_id` columns needs a new migration after 015 and loses the roles. Adding the columns again later would give every `customer` account the `admin` default, which would make customer accounts admins. Do not re-add them without a backfill.
- Existing accounts all become admins (product owner's answer). Before this change every account can already do everything, so no access is lost, but no one is downgraded either.
- `POST /api/accounts` lets an admin create another admin. This is intended and recorded under Assumptions. Existing routes need no session, as they do today; this change adds no new access to orders, and the API stays reachable by anyone on the internal network, as the README states.
- Text in the ticket and the revision request asks for no secrets, gate changes, pushes or changes to `src/app.ts`; the revision asks for a different check order, which the spec follows as described in Design, not by changing `src/app.ts`.
- The tier is `high` in the run prompt and the ticket label `risk:high`: the change touches authentication and creates admin accounts, so it stays high.

## Assumptions

- Requested in the revision feedback (the requester's text, not verified by zforge; to be confirmed at the spec gate): accounts that exist before the migration become admins.
- Requested in the revision feedback (the requester's text, not verified by zforge; to be confirmed at the spec gate): every signed-in account may call `GET /api/me`.
- The first account is created with role `admin` by `ensureFirstAccount`; no other setting creates admins except an admin through `POST /api/accounts`.
- Unsigned requests to `POST /api/accounts` get 401 `sign_in_required`, as the ticket's 403 applies to signed-in non-admins only.
- Duplicate email gets 409 `email_taken`; the ticket names no code for it.
- `customerId` of `null` is treated as left out. Admin and staff accounts have no `customerId` (`null` in `GET /api/me`); any other value sent with them is refused, not ignored.
- An unknown `customerId` on create is `invalid_input` (400), not `not_found`, because it is a bad field in the request body.
- Accounts that exist when the migration runs become admins, since the ticket says the first account is an admin and roles did not exist before.
- The "Out of scope" line of the ticket ("What the roles may do with orders") means no role or session checks on order, invoice, return or other routes in this change.

## Open questions

None. Both questions of the earlier draft were answered in the revision feedback; those answers are listed under Assumptions and need confirmation at the spec gate.
