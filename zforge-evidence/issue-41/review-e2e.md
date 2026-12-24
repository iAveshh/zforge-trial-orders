# End to end review, issue-41 (PR 64)

App at http://127.0.0.1:3000 (ready check: /health). Requests sent with `review http` and `review screenshot`. The database started empty, so the run created one product (REV-1), one warehouse (North), one customer, and two orders.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | GET /api/products/1/stock, before any North count | pass | Main 12, North 0, in id order |
| 2 | POST /api/products/1/stock {warehouseId:2, quantity:40} | pass | 200 {warehouseId:2, name:North, quantity:40} |
| 3 | GET and POST /api/products/999999/stock; POST warehouseId 999 | pass | 404 not_found ("Product not found"); 404 not_found naming warehouseId |
| 4 | POST quantity 1000001 and 1.5 | pass | 400 invalid_input naming quantity. Missing and negative: test only |
| 7 | POST /api/products with stock 12 | pass | 201, stock 12 as a number |
| 8 | GET /api/products; /products page | pass | Stock 52 before shipment; 49 after (review-e2e-1.png) |
| 9 | Overview low-stock count, sum 49, reorder level 10 | pass | Low stock 0 (review-e2e-2.png) |
| 10 | Ship 13 pieces (Main 12, North 40); ship 3 pieces | pass | 409 not_enough_stock "in Main", no change; then 200, Main 12 to 9, North 40 |

Not exercised over HTTP, checked by the trusted tests and by reading the code:

- 5 and 6: migration and rollback (test-output.txt, product-stock-migration.test.ts).
- 11: the race needs a forced row lock (product-stock.test.ts).
- 12: no code reads or writes products.stock (no-product-stock-writers.test.ts; my grep of src/).
- 13: docs/api.md read.
- 14: test-result.json exit 0; the two-Main case is not present (decision d-1).

Totals: 8 passed, 0 failed. Screenshots: review-e2e-1.png (products page), review-e2e-2.png (overview).
