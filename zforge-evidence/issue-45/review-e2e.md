# End to end check: Stock report (issue-45, PR #67)

The app ran at http://127.0.0.1:3000 (ready check passed). Through `node .zforge/zforge.mjs review http` and `review screenshot` I created sample data in the running app: warehouse North (id 2); products E2E-C Cable (Main 4, North 6, reorder 10), E2E-B Bolt (Main 6, North 6, reorder 10), E2E-A Apple (Main 3, reorder 0), E2E-X `<b>Bold</b>` (reorder 0, stock 0).

| AC | Check | Result | Evidence |
|----|-------|--------|----------|
| 1 | GET /reports/stock: 200, h1 "Stock report", 4 rows for 4 products | pass | HTTP 200; review-e2e-1.png |
| 2 | Header Code, Name, Main, North, Total | pass | HTTP response; review-e2e-1.png |
| 3 | Cells: E2E-C 4/6/10, E2E-A 3/0/3, E2E-B 6/6/12, E2E-X 0/0/0 | pass | HTTP response; GET /api/products agrees |
| 4 | Low product first with "Low stock", then code order | pass | E2E-C first; review-e2e-1.png |
| 5 | Reorder level 0 never marked (E2E-A Total 3, E2E-X Total 0) | pass | HTTP response |
| 6 | Total decides: E2E-B 12 above 10 not marked; E2E-C 10 at 10 marked | pass | HTTP response |
| 7 | Nav link after Products on /, /products and /no-such-page (404) | pass | HTTP responses |
| 8 | GET changes no rows | not exercised end to end | Covered by test "changes no stock ... (AC8)" and by reading the code (SELECT only) |
| 9 | `<b>Bold</b>` shown as text on /reports/stock and /products | pass | HTTP responses; review-e2e-1.png |
| 10 | No warehouses / no products layouts | not exercised end to end | Covered by the two AC10 tests in test/stock-report.test.ts (passed) and by reading routes.ts; the running app was not emptied |
| 11 | bash scripts/test.sh passes with new tests | not exercised end to end | Trusted test-result.json exit 0; test-output.txt 513 passed |

Screenshot: `review-e2e-1.png` (the /reports/stock page with the data above).
