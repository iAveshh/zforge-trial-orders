# Review of issue-97 (delivery note on orders)

Diff reviewed: `git diff origin/main...HEAD` (source, migration, docs, tests). Read by hand against `zforge-evidence/issue-97/spec.md`.

## Spec compliance

- AC1: `readNewOrder` reads `deliveryNote` with max 200 (after trimming), optional. `POST /api/orders` and the form (`POST /orders`) both use it. Tests: `test/orders.test.ts` ("reading a new order", "order delivery note in the API and the form"). Met.
- AC2: `getOrder` returns `deliveryNote` (or `null`). `orderPage` shows "Delivery note" when set. Tests: "order delivery note on the pages", "order delivery note in the store". Met.
- AC3: migration `017_delivery_note.sql` adds a nullable column with no backfill; existing rows are `null`. Test: `test/delivery-note-migration.test.ts`. Met.
- Non-goals: the list API (`SUMMARY`) and the CSV export are unchanged; the invoice is unchanged. Met.

## Correctness

- Empty and whitespace-only values map to `null` (`readText(...) || null`). Covered by tests.
- The 201-character refusal happens at input (400 `invalid_input`) and in the database (CHECK constraint). Both covered.
- The new column is passed as a bound parameter (`$3`), so there is no SQL injection path.
- The page template escapes the text. Test: "shows the delivery note on the order page, escaped".
- `createOrder` keeps its old call shape, because the new parameter defaults to `null`. `src/seed.ts` and existing tests are unaffected.
- Dead code or unrelated changes: none found. `test/emails.test.ts` only gains the `deliveryNote: null` field needed by the `Order` type.

## Findings

1. Nit, open (not fixed): in `src/orders/store.ts`, `getOrder` names the query result `note`, but it holds the delivery note row. The name is misleading to a later reader. Renaming it to `delivery` would be clearer. Not changed here: the behaviour is correct and the tests pass, so I left the code as the build committed it.

No other findings. No blocking issues.

Result: the change meets the spec and the review finds no defects that block a human review.
