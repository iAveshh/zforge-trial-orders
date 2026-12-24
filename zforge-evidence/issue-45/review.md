# Review (issue-45, PR 67)

Diff reviewed against origin/main: src/app.ts, src/web/layout.ts, src/reports/routes.ts, src/reports/store.ts, test/stock-report.test.ts.

## Spec compliance
- AC1 to AC10: each has a matching test in test/stock-report.test.ts (checked by reading the file). The test run passed (513 of 513, see test-output.txt).
- AC11: `bash scripts/test.sh` exits 0 and `npm run build` exits 0 (test-result.json).
- Low stock uses `isLowStock` from src/products/store.ts (reorder level above 0 and Total at or below it), so it matches the products page.
- The query is one SELECT with LEFT JOIN to product_stock; missing rows give quantity 0; grouping and ordering happen in TypeScript. No write path, no migration.

## Correctness
- Quantities are placed by warehouse id position (`position` map); a null warehouseId from the LEFT JOIN leaves zeros.
- Ordering: low rows first, stable filter keeps the SQL code order within each group.
- Names and warehouse headers go through the `html` template, so they are escaped (AC9 test).

## Findings
1. Nit (open): `ReportRow.id` in src/reports/store.ts is set in `buildStockRows` but never read by the route or the tests. It is harmless dead data. Not fixed: removing it would change the code after the test run, for no behaviour change. Left open for the author.

## Code quality
- No unrelated changes in src or test. The evidence folder changes are zforge's own.
- No dead code beyond the nit above.
