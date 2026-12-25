# Review: issue-48 (account roles)

Reviewed the diff against origin/main (`git diff origin/main...HEAD`) against spec.md and plan.md.

## Spec compliance

- AC1 (roles, first account admin, invalid role refused): `createAccountAs` in `src/accounts/service.ts` refuses a missing or unknown role with 400 `invalid_input`; `ensureFirstAccount` creates role `admin`. Covered by `test/accounts.test.ts`.
- AC2 (customer needs an existing customer id, 1 to MAX_ID): `customerIdFor` checks the type and range, then the customer row, before the insert. Covered by `test/accounts.test.ts`.
- AC3 (admin or staff take no customer id): `customerIdFor` refuses any value other than missing or null. Covered by `test/accounts.test.ts`.
- AC4 (`GET /api/me`): `src/accounts/routes.ts` returns 200 with email, role and customerId, or 401 `sign_in_required`. Covered by `test/me.test.ts`.
- AC5 (201 with id, email, role, customerId; no password in response): `createAccountAs` returns exactly those fields. Covered by `test/accounts.test.ts`.
- AC6 and AC7 (403 for non-admin, 401 without session, both after the body checks): the order in `createAccountAs` is 401, then 403, then fields. The body checks run earlier in `src/app.ts`, unchanged. Covered by `test/accounts.test.ts`.
- AC8 (body errors before auth errors): inherited from `src/app.ts`, which is unchanged. Covered by `test/accounts.test.ts`.
- AC9 (email taken, 409; concurrent requests): the unique index `accounts_email_lower_key` raises 23505, which `createAccount` in `src/accounts/store.ts` maps to `email_taken`. Covered by the concurrent test at `test/accounts.test.ts:601`.
- AC10 (database check constraint): `db/migrations/015_account_roles.sql` adds `accounts_customer_check`. Covered by direct-insert tests in `test/account-roles-migration.test.ts`.
- AC11 (existing accounts become admin, sign-in still works): the add-default-then-drop migration. Covered by `test/account-roles-migration.test.ts`.
- AC12 (email and password limits): `wellFormed` is exported from `src/accounts/service.ts` and reused. Refusals map to 400 `invalid_input`.
- AC13 (docs): `docs/api.md` Errors table and `README.md` updated.

## Correctness

- SQL is parameterised throughout; no string-built queries.
- The FK name `accounts_customer_id_fkey` used in the 23503 mapping is the Postgres default for `accounts.customer_id`, so it matches.
- The customer existence check runs before the insert. A customer removed between check and insert maps to `invalid_input` through the 23503 branch.
- `findSessionAccount` now returns role and customerId in the same single query, so `GET /api/me` needs no extra query.

## Code quality

- No dead code or unrelated changes found in the source diff.
- No new dependencies.
- Migration file is new and never edited after apply.

## Findings

- None blocking. No open findings. No code changes were needed, so nothing was committed during this review.

## Test run

- `bash scripts/test.sh && npm run build` (workflow record `test-result.json`): exit 0; 50 files, 739 tests passed; typecheck and build exit 0.
