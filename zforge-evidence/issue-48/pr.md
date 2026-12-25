# Sign-in: roles (issue-48)

## Why

Every account is the same, so the application cannot tell an admin from a customer. This change gives each account one role (`admin`, `staff` or `customer`), ties a `customer` account to one customer, and adds the two endpoints that need it: `GET /api/me` and `POST /api/accounts`.

## What changed

Planned, not built yet:

- Migration `db/migrations/015_account_roles.sql` adds `role` (default `admin` for existing rows, then no default) and `customer_id`, with check constraints that the database enforces.
- `GET /api/me` returns `email`, `role` and `customerId` of the signed-in account, and 401 `sign_in_required` without a session.
- `POST /api/accounts` lets only an admin add an account; it answers 403 `not_allowed` to other signed-in accounts and 409 `email_taken` to a duplicate email, including two requests sent at the same time.
- The first account created is an admin; accounts that exist when the migration runs become admins.
- `docs/api.md` and `README.md` say that only the two new routes require a session.

## How verified

Not built yet. The plan: tests written first in `test/accounts.test.ts` and `test/me.test.ts` for each acceptance criterion in the spec, the migration tested on a database that already holds an account, the concurrent-email case tested with two simultaneous calls, and the database constraints tested with direct inserts. Then `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

The tier is high: the change touches sign-in and creates admin accounts.

Rollback is not a plain revert. The migrator only goes forward and refuses to start when the file of an applied migration is missing, so migration 015 stays in the repository when this change is reverted. The older code then still signs people in, but cannot create any account, because its insert does not set `role`, which has no default. Removing the two routes is the code rollback. Dropping the columns needs a new migration and loses the roles; adding them again later would make customer accounts admins, so do not re-add them without a backfill.

Existing accounts all become admins. No access is lost, but no one is downgraded either.

## Out of scope

- What each role may do with orders, invoices, returns, warehouses or prices. No existing route is restricted by role or by session in this change.
- Sign-in and sign-out changes, password rules and session lifetime.
- Editing, deleting or re-roling accounts, and an account management page.
- Dropping the new columns (needs a later migration).
