# End to end: issue-41 (PR 64)

App at http://127.0.0.1:3000 was reachable (GET /health used as ready address; the app answered on its API and pages). Test data was created through the API: product REV-1 (id 1), warehouse North (id 2), customer 1, orders 1 and 2.

## Criteria exercised against the running app

- AC1 (pass): GET /api/products/1/stock returned Main 12, North 0, in id order.
- AC2 (pass): POST /api/products/1/stock {warehouseId 2, quantity 40} returned 200 {warehouseId 2, name North, quantity 40}; a later POST of 6 replaced it.
- AC3 (pass): GET and POST for product 999999 returned 404 not_found; POST with warehouseId 999 returned 404 not_found naming warehouseId; no stock changed.
- AC4 (pass): POST with missing quantity, 1.5, -1 and 1000001 each returned 400 invalid_input naming quantity.
- AC7 (pass): POST /api/products with stock 12 returned 201 with stock 12 (a JSON number).
- AC8 (pass): with Main 12 and North 40, GET /api/products showed stock 52 and the products page showed 52 (review-e2e-1.png).
- AC9 (pass): with Main 6 and North 6 (sum 12, reorder level 10), the overview showed Low stock 0 (review-e2e-3.png).
- AC10 (pass): order 1 of 3 pieces shipped and took Main 6 to 3, North stayed 6. Order 2 of 5 pieces returned 409 not_enough_stock "in Main: 3 left, 5 needed"; stock unchanged.

Overview before the change of stock (review-e2e-2.png) shows Products 1, Low stock 0, for reference.

## Criteria checked without the app

- AC5, AC6, AC11, AC12, AC13 and AC14 were checked from the trusted test results (zforge-evidence/issue-41/test-output.txt: 378 passed) and by reading the migration, the rollback test, the race tests and docs/api.md. The race (AC11) needs a held row lock, which the HTTP interface cannot make.

## Not run

- The app log (zforge-work/e2e/app.log) showed only the start banner; no errors were seen.
- No e2e command is configured for this repository (command.txt not used).
