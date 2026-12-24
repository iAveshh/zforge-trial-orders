# Mark products that are low in stock

## Why

Each product has a reorder level, but nobody notices when its stock falls to or below it. The products page and the overview should show what has to be ordered.

## What changed

- A shared rule, `isLowStock` in `src/products/store.ts` (reorder level above 0 and stock at or below it), decides which products are low in stock.
- The products page shows `Low stock` as plain text in the name cell of each low-stock row (`src/products/routes.ts`). No column is added.
- The overview page has a `Low stock` entry, linking to `/products`, whose count is computed in SQL with the same rule (`src/web/overview.ts`). The link stays on `/products` by decision (a filtered list is out of scope).
- Tests are in `test/low-stock.test.ts`.
- No schema change, no migration and no change to the JSON response of `GET /api/products`.

## How verified

- `bash scripts/test.sh` and `npm run build`: exit 0 (`test-result.json`). Typecheck passed; 12 test files and 112 vitest tests passed, including 10 in `test/low-stock.test.ts`. The pytest run in the same script passed (20 tests).
- `/code-review` (medium): no correctness bug in the feature code; one test-ordering nit, left open (see below).
- `/simplify`: reviewed inline; no change needed.
- Security: manual review (`security.md`). `/security-review` was denied by the run's permission mode, so it was not run.
- Not verified: the keyboard and screen-reader check of the marker. No screenshots were taken. The AI-review e2e round did not start the app (open high finding: `Cannot find module .../review-app/dist/server.js`; its cause is not established). Its AC checks were from code and tests only. The app starting through `scripts/start.sh` is not verified here.
- Open items: the e2e high finding above, and a test-ordering nit in `test/low-stock.test.ts` (a `/code-review` inference: tests appear to depend on fixtures created by earlier tests; not run).

- AC1: test/low-stock.test.ts, "marks a product at or below its reorder level" - passed
- AC2: test/low-stock.test.ts, "does not mark a product above its reorder level" - passed
- AC3: test/low-stock.test.ts, "never marks a product with a reorder level of 0" - passed
- AC4: test/low-stock.test.ts, "shows the count that the API data gives" and "agrees with the number of marked rows on the products page" - passed
- AC5: test/low-stock.test.ts, "follows changes in stock and reorder level without other steps" - passed (direct database updates; the order path that also changes stock is not covered by a test in this change)
- AC6: test/low-stock.test.ts, "keeps the product fields unchanged and adds no low-stock field" - passed
- AC7: `bash scripts/test.sh` (112 tests passed) and `npm run build` (exit 0) - passed

## Risk and rollback

Low risk: the change reads existing columns and adds text to the products page and the overview. The count query adds one more count over the products table, which is small for this client. Rollback is a revert of the commit; no data is changed, so nothing needs to be restored.

## Out of scope

E-mails and automatic orders to suppliers, changes to how stock or reorder levels are stored, changes to the JSON response of `GET /api/products`, and a filtered product list linked from the overview count.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
