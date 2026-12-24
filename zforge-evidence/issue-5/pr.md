# Mark products that are low in stock

## Why

Each product has a reorder level, but nobody notices when its stock falls to or below it. The products page and the overview should show what has to be ordered.

## What changed

- A shared rule, `isLowStock` in `src/products/store.ts` (reorder level above 0 and stock at or below it), decides which products are low in stock.
- The products page shows `Low stock` as plain text in the name cell of each low-stock row (`src/products/routes.ts`). No column is added.
- The overview page has a `Low stock` entry, linking to `/products`, whose count is computed in SQL with the same rule (`src/web/overview.ts`).
- Tests are in `test/low-stock.test.ts`.
- No schema change, no migration and no change to the JSON response of `GET /api/products`.

## How verified

- `bash scripts/test.sh`: exit 0. Typecheck passed; 12 test files and 112 tests passed, including 10 in `test/low-stock.test.ts`.
- The Python tests in the same script (`.venv/bin/python -m pytest invoice-service`): exit 0, 20 passed.
- `npm run build`: exit 0.
- Automated review: `/code-review` found no correctness bugs.
- Security: a manual review of the diff (the `/security-review` skill was denied by the run's permission mode, so it was not run). No findings.
- Not verified: the keyboard and screen-reader check of the marker, and the before/after screenshots of the products page and overview. Neither was done.

- AC1: test/low-stock.test.ts, "marks a product at or below its reorder level" - passed
- AC2: test/low-stock.test.ts, "does not mark a product above its reorder level" - passed
- AC3: test/low-stock.test.ts, "never marks a product with a reorder level of 0" - passed
- AC4: test/low-stock.test.ts, "shows the count that the API data gives" and "agrees with the number of marked rows on the products page" - passed
- AC5: test/low-stock.test.ts, "follows changes in stock and reorder level without other steps" - passed (the test changes stock and reorder level by direct database update; the order path that also changes stock is not covered by a test in this change)
- AC6: test/low-stock.test.ts, "keeps the product fields unchanged and adds no low-stock field" - passed
- AC7: `bash scripts/test.sh` (112 tests passed) and `npm run build` (exit 0) - passed

## Risk and rollback

Low risk: the change reads existing columns and adds text to the products page and the overview. The count query adds one more count over the products table, which is small for this client. Rollback is a revert of the commit; no data is changed, so nothing needs to be restored.

## Out of scope

E-mails and automatic orders to suppliers, changes to how stock or reorder levels are stored, changes to the JSON response of `GET /api/products`, and a link from the overview count to a filtered product list.
