# Review of issue-98 (save where an order came from)

Reviewed by reading `git diff origin/main...HEAD` (source, migration, docs and tests) against `zforge-evidence/issue-98/spec.md`.

## Spec compliance

- AC1 (phone, email, web are stored): `test/orders.test.ts`, "keeps the source %s that the API call names". Met.
- AC2 (absent or null means phone): `test/orders.test.ts`, "is phone when the API call leaves it out or sends null". Met.
- AC3 (empty string, `Phone`, number, boolean, other word: 400, no order): `test/orders.test.ts`, "refuses %s as a source". Met.
- AC4 (form select, default phone, form post stores the source, refused form value gives the error page and no order): `test/order-page-source.test.ts`, three tests. Met.
- AC5 (source on GET detail, GET list and POST answers): the list and the POST and add-line answers are asserted; `getOrder` reads through the same `SUMMARY` query, so the detail answer carries it too. Met.
- AC6 (order page shows the source to staff and to the owning customer): `test/order-page-source.test.ts`, "shows the source to staff and to the customer of the order". Met.
- AC7 (existing orders read phone after migration 017): `test/order-source-migration.test.ts`. Met.
- Non-goals: no report, no change to the CSV columns (`src/orders/csv.ts` is untouched and `test/orders-csv.test.ts` only adds a check), no change to prices, stock, invoices or returns. Met.

## Correctness and code quality

- `readSource` in `src/orders/input.ts` checks the type and the membership in `SOURCES` before any database work, so a refused value creates nothing.
- `createOrder` binds the source as a query parameter. The `CHECK` constraint in the migration is a second guard.
- The `Source` type is a type-only import from `input.ts` into `store.ts`; there is no runtime cycle.
- No dead code, no unrelated changes. The `zforge-evidence/issue-98/` files in the diff are evidence written by the workflow.

## Findings

No findings that need a fix. Nothing was changed by this review, and no open findings are left.
