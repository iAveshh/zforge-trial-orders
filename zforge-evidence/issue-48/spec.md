# Sign-in: roles (issue-48, #48)

## Problem

Every account is the same. Accounts and sign-in exist (`POST /api/sign-in`, the `/sign-in` page, the `accounts` and `sessions` tables from migration 014), but an account has no role and is not tied to a customer, so the application cannot tell an admin from a customer. `POST /api/accounts` does not exist yet, and there is no `GET /api/me`.

## Goals

- Each account has exactly one role: `admin`, `staff` or `customer`.
- A `customer` account belongs to exactly one customer (`customerId`). Admin and staff accounts belong to no customer.
- The first account created is an admin.
- `GET /api/me` returns the `email`, `role` and `customerId` of the signed-in account.
- Only an admin can add accounts through `POST /api/accounts`.

## Non-goals

- What each role may do with orders, invoices, returns, warehouses or prices. The ticket puts this out of scope; no existing route is restricted by role in this change. Every existing route stays open to any session, as today.
- Changing the sign-in or sign-out flow, password rules or session lifetime.
- Editing or deleting accounts, changing a role after creation, or a UI for account management. Only the API in this change.
- Role-based access on the existing `/sign-in` page.

## Design

Data (new migration `db/migrations/015_account_roles.sql`):

- `ALTER TABLE accounts ADD COLUMN role text NOT NULL DEFAULT 'admin'`, then `ALTER COLUMN role DROP DEFAULT`. The default fills existing rows with `admin` (see Assumptions); the drop means new rows must name a role.
- A check constraint `role IN ('admin', 'staff', 'customer')`.
- `ADD COLUMN customer_id integer NULL REFERENCES customers(id)`, matching the type of `orders.customer_id`.
- A check constraint: `(role = 'customer' AND customer_id IS NOT NULL) OR (role <> 'customer' AND customer_id IS NULL)`, so the database enforces the rule and not only the API.

Code:

- `src/accounts/store.ts`: `createAccount` takes the role and `customerId`. `findSessionAccount` also returns `role` and `customerId`, so `GET /api/me` needs one query.
- `src/accounts/service.ts`: `ensureFirstAccount` creates the first account with role `admin`.
- A new route `GET /api/me` in `src/accounts/routes.ts`. With no live session it answers 401 `sign_in_required`. With a session it answers 200 with `{ email, role, customerId }`, where `customerId` is `null` for admin and staff.
- A new route `POST /api/accounts` in `src/accounts/routes.ts`. It reads the JSON body `{ email, password, role, customerId }`. The checks run in this order, all in the service layer:
  1. Origin and body-size checks already applied to every POST route (`foreign_origin` 403, `too_large` 413).
  2. No live session: 401 `sign_in_required`.
  3. Live session whose account is not an admin: 403 `not_allowed`. This is checked before the body is read, so a non-admin learns nothing from the body.
  4. Invalid body: 400 `invalid_input`. This covers a missing or unknown `role`, role `customer` without a `customerId`, `customerId` on an admin or staff account, a `customerId` that names no customer, and a bad email or password.
  5. Email already in use (case-insensitive, as the unique index is): 409 `email_taken`.
  6. Success: 201 with `{ id, email, role, customerId }`. The password and its hash are never returned or logged.
- Input limits are the same as for `signIn`: the email is trimmed first; it must not be empty, must be at most 254 characters and must not contain a zero byte; the password must not be empty and must be at most 1024 characters. These checks are in `wellFormed` and are reused, not copied.
- The password is hashed with the existing `hashPassword`, as `ensureFirstAccount` does.
- Role checks live in the service layer, so the same rules apply whatever calls it.

Docs: `docs/api.md` gets entries for `GET /api/me` and `POST /api/accounts`, and the Errors table gets rows for `sign_in_required` (401), `not_allowed` (403) and `email_taken` (409), with the new endpoints in its "Calls" column.

Tests (written first, in `test/accounts.test.ts` and a new `test/me.test.ts` if needed): each acceptance criterion below has a test; the migration is tested on a database that already holds an account.

## Alternatives

- Role as a separate table (`roles` or `account_roles`): more flexible for later roles, but the ticket has three fixed roles and a check constraint is enough. Rejected for now.
- Store `customerId` for all accounts, nullable, and check only in code: rejected, because the database check is cheap and prevents bad rows from other writers.
- Restrict `GET /api/me` and `POST /api/accounts` by role in a generic middleware: rejected, the ticket asks for two endpoints only and no other route is restricted.

## Acceptance criteria

1. An account is `admin`, `staff` or `customer`. Any other role, or a missing role, is refused with 400 `invalid_input`. A `customer` account has a `customerId` naming an existing customer. The first account created (by `ADMIN_EMAIL` and `ADMIN_PASSWORD` at start-up, when no account exists) is an admin.
2. `GET /api/me` with a live session returns `email`, `role` and `customerId` of the signed-in account with status 200; `customerId` is `null` for admin and staff accounts. Without a live session it returns 401 `sign_in_required`.
3. `POST /api/accounts` with `{ "email", "password", "role", "customerId" }` by an admin creates the account and returns 201 with `id`, `email`, `role` and `customerId`. The password is not in the response or the logs.
4. `POST /api/accounts` by a signed-in account that is not an admin (`staff` or `customer`) returns 403 `not_allowed` and creates nothing.
5. `POST /api/accounts` without a live session returns 401 `sign_in_required` and creates nothing.
6. `POST /api/accounts` with role `customer` and no `customerId`, or with a `customerId` that names no customer, returns 400 `invalid_input` and creates nothing. A `customerId` on an admin or staff account returns 400 `invalid_input`.
7. `POST /api/accounts` with an email already in use (any letter case) returns 409 `email_taken` and creates nothing.
8. The database refuses a `customer` account without a `customer_id`, and an admin or staff account with one.
9. After the migration, every account that existed before it has role `admin` and no `customer_id`, and sign-in still works for it.
10. The Errors table in `docs/api.md` lists `sign_in_required`, `not_allowed` and `email_taken`.

## Risks and rollback

- Migration on existing data: the add-with-default-then-drop approach above runs on a non-empty table. Rollback: drop the two columns and their constraints; sign-in and sessions do not depend on them.
- Existing accounts all become admins. Before this change every account can already do everything, so no access is lost, but no one is downgraded either. Flagged under Assumptions.
- `POST /api/accounts` lets an admin create another admin. This is intended, and recorded under Assumptions. Existing routes stay open to any session, as they are today; this change adds no new access to orders, and the API is reachable by anyone on the internal network with a session, as the README already states. Rollback: remove the two routes.
- The ticket text contains no instructions to the agent. Nothing in it asks for secrets, gate changes or pushes.
- The tier is `high` in the run prompt and the ticket label `risk:high`: the change touches authentication and creates admin accounts, so it stays high.

## Assumptions

- The first account is created with role `admin` by `ensureFirstAccount`; no other setting creates admins except an admin through `POST /api/accounts`.
- Unsigned requests to `POST /api/accounts` get 401 `sign_in_required` (the ticket only names 403 for signed-in non-admins).
- Duplicate email gets 409 `email_taken`; the ticket does not name a code for it.
- Admin and staff accounts have no `customerId` (`null` in `GET /api/me`); a `customerId` sent with them is refused, not ignored.
- An unknown `customerId` on create is `invalid_input` (400), not `not_found`, because it is a bad field in the request body.
- Accounts that exist when the migration runs become admins, since the ticket says the first account is an admin and roles did not exist before.
- The "Out of scope" line of the ticket ("What the roles may do with orders") means no role checks on order, invoice, return or other routes in this change.

## Open questions

- Should accounts that existed before the migration become admins, or should a person pick each one's role? Default taken: admins, as above. Requester to confirm in a comment.
- Should staff accounts be able to call `GET /api/me` only, or is that the same for every role? Default taken: every signed-in account can call it.
