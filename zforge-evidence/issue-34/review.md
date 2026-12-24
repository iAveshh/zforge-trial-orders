# Review: issue-34 (price lists)

Reviewed: `git diff origin/main...HEAD` for `src/`, `db/migrations/006_price_lists.sql`, `docs/api.md`, and the tests in `test/price-lists.test.ts` and `test/price-lists-store.test.ts`. Compared against `zforge-evidence/issue-34/spec.md`.

## Spec compliance (acceptance criteria)

- AC1 (create list, returns `prices: []`): `addPriceList` in `src/price-lists/store.ts`; test "creates a list with no prices". Met.
- AC2 (list all lists): `listPriceLists`; test "lists the lists". Met.
- AC3 (set and change a product price, one price per product): upsert in `setPrice` on the `(price_list_id, product_id)` key; test "sets the price of a product, and changes it when set again". Met.
- AC4 (give and remove a customer's list): `setCustomerPriceList`; test "gives a customer a price list and removes it again". Met.
- AC5 (`priceListId` on customer GET and POST, `null` by default): `COLUMNS` in `src/customers/store.ts`; test "shows priceListId on customers, null for a new customer". Met.
- AC6 (name validation: missing, non-text, blank, zero byte, over 200 chars): `readText` in `src/http/input.ts`; name tests in `test/price-lists.test.ts`. Met.
- AC7 (name unique ignoring case and spaces, `name_taken` 409, nothing changed): `ON CONFLICT (lower(name)) DO NOTHING` in `addPriceList`; tests in `test/price-lists.test.ts` and `test/price-lists-store.test.ts`. Met.
- AC8 (price whole number 0 to 10000000): `readPrice`, plus the `CHECK` constraint in the migration; test in `test/price-lists.test.ts`. Met.
- AC9 (unknown ids give `not_found`): `checkId`, the FK violation mapping (SQLSTATE 23503) and the customer `UPDATE ... RETURNING` check; test "answers not_found for an unknown list, product or customer". Met.
- AC10 (`docs/api.md`): four calls, bodies, answers, error rows including `name_taken`, and the `priceListId` field. Checked in the diff. Met.
- AC11 (tests and build pass): `bash scripts/test.sh` exit 0 (267 tests in 20 files), `npm run build` exit 0. Met.

## Correctness

- A concurrent duplicate name gives no returned row from `ON CONFLICT DO NOTHING`, so the code path answers `name_taken`, not `internal_error`. This is read from the code only: no test runs two inserts at once, so the concurrent case is not verified by tests.
- Foreign-key violations on the prices and customer-list paths map to `not_found` (SQLSTATE 23503). Ids outside 1..MAX_ID are refused before the database is queried.
- The migration is additive: a nullable column and two new tables. Existing rows and calls keep their behaviour.
- The price ceiling is 10000000 in the API check and the DB `CHECK`, the same as the product limit as the spec requires.
- Order, quote and invoice code is not changed.

## Code quality

- No dead code found in the new modules.
- No unrelated changes in the diff. The `zforge-evidence/issue-34/**` files are workflow evidence.
- `pr.md` in the diff was still the plan-stage draft ("Not built yet"). It is rewritten in this run.
- Migration number: `006_price_lists.sql` is the number the requester chose in a revision (see `plan.md`); `005` is reserved for another change. `src/db/migrate.ts` refuses a migration numbered before one already applied, so the two changes must be sequenced by the requester. This is recorded in the PR risk section. It is not a defect in this change.

## Findings

No defects found. No code changes were made, so nothing needed a fix commit.

Open findings: none. Concern raised by the reviewer subagent at the pre-done checkpoint, and how it was resolved:
- `pr.md` stale: rewritten to the built state in this run.
- Migration ordering: documented in the PR risk section and in this file; a requester decision.
- Concurrent duplicate-name case untested: wording above corrected to say it is read from code only.
