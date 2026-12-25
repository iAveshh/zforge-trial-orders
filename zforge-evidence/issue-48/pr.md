# Sign-in: roles

## Why
Every account is the same, so the application cannot tell an admin from a customer. This change gives each account a role (`admin`, `staff` or `customer`), ties a customer account to one customer, and adds `GET /api/me` and an admin-only `POST /api/accounts`.

## What changed
Planned, not built yet:
- A migration adds `role` and `customer_id` to `accounts`, with database checks; existing accounts become admins.
- `GET /api/me` returns `email`, `role` and `customerId` of the signed-in account.
- `POST /api/accounts` lets an admin add an account; others get 403 `not_allowed`.
- The first account created from the environment is an admin.

## How verified
Not built yet. The plan is to test each acceptance criterion in `test/accounts.test.ts` (and a `test/me.test.ts` if needed) with `bash scripts/test.sh`, and to check the migration on a database that already holds an account.

## Risk and rollback
The change touches sign-in data and creates admin accounts, so it is high risk. The migration adds columns with checks; rollback drops them. Sessions and sign-in do not depend on the new columns. Removing the two routes rolls back the API.

## Out of scope
What each role may do with orders, invoices, returns and other routes; changing or deleting accounts; account management UI; changes to the sign-in flow or passwords.
