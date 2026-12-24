# End to end review, issue-41 (PR 64)

App: http://127.0.0.1:3000 (started by zforge, `aiReview.e2e.use`: api, browser). Requests went through `node .zforge/zforge.mjs review http` and `review screenshot`. Test data (warehouse North, product REV-E2E-1 with code, a customer, two orders) was created in the running app through its API during these checks.

| # | Criterion | Check | Result | Evidence |
|---|---|---|---|---|
| 1 | 1 | GET /api/products/1/stock | pass: 200, Main 12, North 0 (one entry per warehouse, id order) | response |
| 2 | 2 | POST {warehouseId 2, quantity 40} | pass: 200, North 40 | response |
| 3 | 2 | POST {warehouseId 2, quantity 41}, then GET | pass: 200, North 41 (replaced, not added) | response |
| 4 | 3 | GET /api/products/999999/stock | pass: 404 not_found | response |
| 5 | 3 | POST /api/products/999999/stock | pass: 404 not_found | response |
| 6 | 3 | POST warehouseId 999999 | pass: 404 not_found, message names warehouseId, no change | response |
| 7 | 4 | POST quantity 1000001 | pass: 400 invalid_input, names quantity | response |
| 8 | 4 | POST quantity -1 | pass: 400 invalid_input, names quantity | response |
| 9 | 4 | POST quantity 1.5 | pass: 400 invalid_input, whole number | response |
| 10 | 7 | POST /api/products with stock 12 | pass: 201, stock 12; Main row 12 | response |
| 11 | 8 | GET /api/products | pass: stock 52 (12 + 40) | response |
| 12 | 8 | /products page | pass: shows 52 | review-e2e-1.png |
| 13 | 10 | Ship order 1 (13 pieces, Main holds 12) | pass: 409 not_enough_stock "in Main: 12 left, 13 needed", nothing shipped | response |
| 14 | 10 | Ship order 2 (3 pieces) | pass: 200 shipped; Main 9, North unchanged at 40 | response, GET stock |
| 15 | 9 | Overview low-stock count (sum 49, reorder level 10) | pass: Low stock 0 (Main alone, 9, would be low) | review-e2e-2.png |

Not exercised over HTTP: criterion 5 and 6 (migration), 11 (the race is forced by a row lock inside the test suite), 12 and 13 (code and documentation checked by reading and by test results), and the missing-quantity case of criterion 4 (covered by its test, which passed). Criterion 14 is the test suite, exit 0.

Passed: 15. Failed: 0.
