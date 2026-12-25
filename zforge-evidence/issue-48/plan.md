# Sign-in: roles (issue-48, #48): implementation plan

## Overview

Add one role (`admin`, `staff`, `customer`) to every account, tie `customer` accounts to a customer through `customer_id`, add `GET /api/me` and `POST /api/accounts` (admin only). Existing routes stay open, as today. Each task is a red-green step that leaves the tree green: the failing test is written and run first, then the code. Tests and the build run only through `bash scripts/test.sh` and `npm run build`. The plan adds no other project command.

Tier: high. Tasks: 7. Acceptance criteria are numbered as in the spec (AC1 to AC13). The test database and its URL come from the environment (`ZFORGE_DB_HOST`, `ZFORGE_DB_PORT`, `ZFORGE_DB_URL`); no value is written here.

## Coverage of the acceptance criteria

| AC | Covered by |
|----|-----------|
| 1 | Task 1 (column, check, no default), Task 2 (first account admin), Task 4 (role rule) |
| 2 | Task 4 (customerId rules, customer existence check) |
| 3 | Task 4 (customerId on admin/staff refused) |
| 4 | Task 3 (`GET /api/me`) |
| 5 | Task 4 (201 body), Task 5 (route) |
| 6 | Task 4 (admin check in the service), Task 5 (403 over HTTP) |
| 7 | Task 5 (401 without session) |
| 8 | Task 5 (body checks before 401/403) |
| 9 | Task 1 (23505 mapping), Task 5 (409 and race test) |
| 10 | Task 1 (direct-insert tests) |
| 11 | Task 1 (migration on a database that holds an account) |
| 12 | Task 4 (wellFormed reused) |
| 13 | Task 6 (docs and README) |

## Task 1: migration 015, store signature, first account, existing tests

Files: `db/migrations/015_account_roles.sql` (new), `test/account-roles-migration.test.ts` (new), `src/accounts/store.ts`, `src/accounts/service.ts`, `test/accounts.test.ts`.

This task is one commit. Migration 015 makes `role` NOT NULL with no default, so the store, the first-account code and the existing tests change in the same commit, or the tree is red.

Test first:
- `test/account-roles-migration.test.ts`, following `test/returns-condition-migration.test.ts`: migrate to 014, insert an account with `email, password_hash` only, run 015. The account has `role = 'admin'` and `customer_id IS NULL`, and `findAccountByEmail` still returns it (AC 11).
- Direct inserts: a `customer` without `customer_id` is refused; an `admin` or `staff` with a `customer_id` is refused; a `customer` with a real `customer_id` is accepted; role `owner` is refused; an insert without `role` is refused (no default) (AC 1, AC 10).
- `test/accounts.test.ts`: a `customer` row stores its `customer_id`; a second insert of the same email in any letter case throws `AppError` 409 `email_taken` and creates no row (AC 9). The first account created by `ensureFirstAccount` has `role` `admin` and `customer_id` null (AC 1).
- Expected before the change: the new tests fail (no 015, no role).

Implementation:
- `015_account_roles.sql`:
```
ALTER TABLE accounts ADD COLUMN role text NOT NULL DEFAULT 'admin';
ALTER TABLE accounts ALTER COLUMN role DROP DEFAULT;
ALTER TABLE accounts ADD CONSTRAINT accounts_role_check CHECK (role IN ('admin', 'staff', 'customer'));
ALTER TABLE accounts ADD COLUMN customer_id integer NULL REFERENCES customers(id);
ALTER TABLE accounts ADD CONSTRAINT accounts_customer_check CHECK ((role = 'customer' AND customer_id IS NOT NULL) OR (role <> 'customer' AND customer_id IS NULL));
```
The file is never edited after it is applied.
- `src/accounts/store.ts`: `createAccount(pool, email, passwordHash, role, customerId)` inserts `role` and `customer_id`. A `DatabaseError` with code `23505` and constraint `accounts_email_lower_key` throws `AppError(409, 'email_taken', 'That email is already in use')`, as `src/warehouses/store.ts` does; other errors are rethrown. `Account` gains `role` and `customerId`; `findAccountByEmail` and `findSessionAccount` select them, so `findSessionAccount` answers `{ id, email, role, customerId }` in one query.
- `src/accounts/service.ts`: `ensureFirstAccount` calls `createAccount(client, email, hash, 'admin', null)`.
- `test/accounts.test.ts`: every existing `createAccount` call passes the role and customer (`'admin', null` where no role is meant), and the test that reads the 014 column list of `accounts` is adjusted to the columns of 015.

Verification: `bash scripts/test.sh`. Expected: the type check passes, the new migration and store tests pass, and the existing migration and account tests still pass.

Commit: `Account roles: migration 015, store and first admin (issue-48)`

## Task 2: `GET /api/me`

Files: `src/accounts/routes.ts`, `test/me.test.ts` (new).

Test first (`test/me.test.ts`, `startApp` as in `test/accounts.test.ts`):
- No cookie: 401 `sign_in_required` (AC 4). An unknown token: 401 `sign_in_required`.
- Admin session: 200 `{ email, role: 'admin', customerId: null }`. Staff session: `role: 'staff'`, `customerId: null`. Customer session: `role: 'customer'` and the customer's id (AC 4, any role may call it).
- The body has no `password_hash` and no token.
- Expected before the change: fails (route answers 404).

Implementation: `GET /api/me` in `src/accounts/routes.ts`. If `session` is undefined or `findSessionAccount` returns nothing, throw `AppError(401, 'sign_in_required', 'Sign in first')`. Otherwise `{ status: 200, json: { email, role, customerId } }`. No body is read.

Verification: `bash scripts/test.sh`. Expected: the `me` tests pass.

Commit: `Account roles: GET /api/me (issue-48)`

## Task 3: admin-create rules in the service layer

Files: `src/accounts/service.ts`, `test/accounts.test.ts`.

Export `wellFormed` (it is private today) so the create path reuses the same email and password limits (AC 12). Add a service function (for example `createAccountAs(pool, caller, fields)`) that takes the caller's account from the route, so the role rules live in the service and apply whatever calls it (spec Design). Checks, in this order, after the route has done origin and body (Task 5):
1. Caller: `caller` is undefined (no live session): 401 `sign_in_required`. A caller whose role is not `admin`: 403 `not_allowed` (AC 6, AC 7).
2. `role` missing or not one of `admin`, `staff`, `customer`: 400 `invalid_input` (AC 1).
3. `customerId`: for role `customer`, must be a whole number from 1 to `MAX_ID` (`src/http/input.ts`) that names an existing customer (checked with `SELECT 1 FROM customers WHERE id = $1` before the insert). A missing or `null` value, a non-whole number, or an unknown id: 400 `invalid_input` (AC 2). For role `admin` or `staff`, any value other than missing or `null`: 400 `invalid_input` (AC 3).
4. Email and password through `wellFormed` on the trimmed email: otherwise 400 `invalid_input` (AC 12).
5. Hash with `hashPassword`, insert with `createAccount` (Task 1). Duplicate email: 409 `email_taken` from the store (AC 9). Return `{ id, email, role, customerId }` (AC 5). The password and hash are never logged or returned.

Test first (service level, `test/accounts.test.ts`): one case per rule, asserting the error code and that no row was created. Expected before the change: fails (function does not exist).

Verification: `bash scripts/test.sh`. Expected: the service rule tests pass.

Commit: `Account roles: create rules in the service (issue-48)`

## Task 4: `POST /api/accounts` route and the HTTP checks

Files: `src/accounts/routes.ts`, `test/accounts.test.ts` (HTTP block).

Route: `POST /api/accounts` with `handle: async ({ pool, fields, session })`. It looks up the caller from `session` with `findSessionAccount` and passes it to the service of Task 3. `src/app.ts` is not changed: it already answers, before the handler runs, 403 `foreign_origin` for a foreign origin, 413 `too_large` over 102,400 bytes, and 400 `invalid_input` for a body that is not valid JSON or not an object. An empty body counts as no fields.

Test first (HTTP, `startApp`):
- Admin posts a valid `customer` body: 201 with `{ id, email, role, customerId }`; the password is in neither the response nor the logs (AC 5).
- Staff and customer sessions post a well-formed body with any fields: 403 `not_allowed`, nothing created (AC 6).
- No cookie with a well-formed body: 401 `sign_in_required`, nothing created (AC 7).
- A body that is not JSON, not an object or over 102,400 bytes: 400 or 413 with no cookie and with a staff cookie (AC 8). An invalid field with no cookie: 401, not 400 (AC 8).
- Race: two `POST` requests with the same new email sent through `Promise.all`: one 201, one 409 `email_taken`, one row (AC 9).
- Expected before the change: fails (route answers 404).

Verification: `bash scripts/test.sh`. Expected: all route tests pass, including the race test.

Commit: `Account roles: POST /api/accounts (issue-48)`

## Task 5: documentation

Files: `docs/api.md`, `README.md`, `test/accounts.test.ts` (startup and documentation block).

Test first: `docs/api.md` contains `GET /api/me` and `POST /api/accounts`; the Errors table has rows for `sign_in_required` (401), `not_allowed` (403) and `email_taken` (409); the rows `sign_in_required`, `invalid_input`, `too_large` and `foreign_origin` name the two new endpoints in their Calls column where they apply; `README.md` states that only `GET /api/me` and `POST /api/accounts` require a session and no longer says there is no sign-in (AC 13). Expected before the change: fails.

Implementation: update `docs/api.md` (the sentence saying no route requires a session yet, the new entries, the Errors rows) and `README.md` (line 5), as the spec's Docs section says. Keep the statement that anyone who can reach the application can still use the other routes.

Verification: `bash scripts/test.sh`. Expected: the documentation tests pass.

Commit: `Account roles: docs (issue-48)`

## Task 6: whole build and final check

Run `npm run build`. Expected: passes. Run `bash scripts/test.sh`. Expected: type check, npm test and the invoice-service pytest all pass.

Run `git status`. Expected: only the files named in Tasks 1 to 5 changed, plus whichever `zforge-evidence/issue-48/*` files were already modified. No change under `.zforge/**`, `.claude/**`, `.github/workflows/**`, `src/app.ts` or `zforge.yaml`.

Commit: none unless a fix is needed.

## Risks and checks

- Migration on existing data: Task 1 runs 015 on a database that already holds an account (AC 11).
- `accounts.customer_id` is `integer`, like `orders.customer_id` in `db/migrations/002_orders.sql`; `customers` is from `db/migrations/001_catalogue.sql`.
- No secret or environment value goes into code, tests or docs. The test database URL is read from `ZFORGE_DB_URL` as the existing tests do.
- No formatting step: zforge formats the change's files.
- No local service is started by the plan; the tests use the variables set by the run.
