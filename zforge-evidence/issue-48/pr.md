# Sign-in: account roles

## Why

Every account was the same, so the application could not tell an admin from a customer. This change gives each account exactly one role (`admin`, `staff` or `customer`), ties a `customer` account to one customer, and adds the two endpoints that need the roles: `GET /api/me` and `POST /api/accounts`.

## What changed

- Migration `db/migrations/015_account_roles.sql` adds `role` (existing rows become `admin`, then the default is dropped) and `customer_id`, with check constraints the database enforces: a `customer` account has a customer, and an admin or staff account has none.
- `GET /api/me` returns the `email`, `role` and `customerId` of the signed-in account to any signed-in account. Without a live session it answers 401 `sign_in_required`.
- `POST /api/accounts` lets only an admin add an account. The body checks run first, then the session check (401 `sign_in_required`), then the admin check (403 `not_allowed`), then the fields. A duplicate email in any letter case answers 409 `email_taken`, including two requests sent at the same time.
- The first account created at start-up is an admin. Accounts that exist when the migration runs become admins.
- `docs/api.md` and `README.md` say that only `GET /api/me` and `POST /api/accounts` require a session. The Errors table gets `sign_in_required`, `not_allowed` and `email_taken`.

## How verified

The test suite, the typecheck and the production build all pass: `bash scripts/test.sh` and `npm run build` exit 0, with every test passing. Each test named below is in the test suite.

- AC1: `test/accounts.test.ts` "refuses a missing role or one that is not admin, staff or customer, as 400 invalid_input" - passed; the first account is an admin: "gives the first account the role admin and no customer" - passed
- AC2: `test/accounts.test.ts` "answers 400 invalid_input for a customer id that is missing, unknown, or on an admin, and creates nothing" - passed; "refuses a customer account without a real customer id, as 400 invalid_input" - passed; "refuses a customer removed between the check and the insert as 400 invalid_input, not a database error" - passed
- AC3: `test/accounts.test.ts` "creates an admin or staff account with no customer id, whether the field is left out or null" - passed; "refuses any customer id on an admin or staff account, as 400 invalid_input" - passed
- AC4: `test/me.test.ts` "answers the admin with email, role and a null customerId", "answers the staff account with role staff and a null customerId", "answers the customer account with its role and customer id" - passed; "answers 401 sign_in_required with no cookie" - passed
- AC5: `test/accounts.test.ts` "lets an admin add an account: 201 with its id, email, role and customerId" - passed; "never logs or returns the password or its stored hash, on a 201 or a 409" - passed
- AC6: `test/accounts.test.ts` "answers 403 not_allowed to a staff or customer session and creates nothing" - passed; "refuses a staff or customer caller as 403 not_allowed, and creates nothing" - passed
- AC7: `test/accounts.test.ts` "answers 401 sign_in_required to a request with no cookie and creates nothing" - passed; "refuses a request with no caller as 401 sign_in_required, and creates nothing" - passed
- AC8: `test/accounts.test.ts` "answers the body checks before the sign-in and admin checks" - passed
- AC9: `test/accounts.test.ts` "lets exactly one of two requests with the same new email through, and makes one row" - passed; "refuses a second account with the same email in any letter case, with email_taken, and creates no row" - passed
- AC10: `test/account-roles-migration.test.ts` "refuses a customer account with no customer_id" - passed; "refuses an admin or staff account that names a customer" - passed
- AC11: `test/account-roles-migration.test.ts` "gives an account that existed before the migration the role admin, and it can still sign in" - passed
- AC12: `test/accounts.test.ts` "refuses an email or password outside the limits, as 400 invalid_input, and creates nothing" - passed
- AC13: `test/accounts.test.ts` "names the two calls that require a session, in both files" - passed; "gives the account calls their own entries and the Errors rows for the new codes" - passed

Not verified: no manual check in a running browser or against a live deployment. The concurrent-email case is tested with two simultaneous calls in the test suite, not against a production-like load.

## Risk and rollback

The tier is high: the change touches sign-in and creates admin accounts.

Rollback is not a plain revert. The migrator only goes forward and refuses to start when the file of an applied migration is missing, so migration 015 stays in the repository when this change is reverted. The older code still signs people in, but cannot create any account, because its insert does not set `role`, which has no default. Removing the two routes is the code rollback. Dropping the columns needs a new migration and loses the roles; adding them again later would make customer accounts admins, so do not re-add them without a backfill.

Existing accounts all become admins. No access is lost, but no one is downgraded either. Any admin can create another admin, as the spec intends; existing routes still need no session, as the README states.

## Out of scope

- What each role may do with orders, invoices, returns, warehouses or prices. No existing route is restricted by role or by session in this change.
- Sign-in and sign-out changes, password rules and session lifetime.
- Editing, deleting or re-roling accounts, and an account management page.
- Dropping the new columns (needs a later migration).
- Role-based access on the existing `/sign-in` page.
