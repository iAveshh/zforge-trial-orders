# End to end review, issue-43 (PR 68), round 2

The app ran at http://127.0.0.1:3000 (`aiReview.e2e.use`: api, browser). The app's database was seeded for this review with warehouses North (id 2) and East (id 3), product RV-1 (id 1), and stock Main 30, North 5. Requests were sent with `node .zforge/zforge.mjs review http`.

Criterion by criterion:

1. **AC1, pass.** `POST /api/transfers` 1->2, quantity 10: 201. Stock after: Main 20, North 15.
2. **AC2, pass.** The 201 body has productId, fromWarehouseId, toWarehouseId, quantity, and from/to counts after the move (20 and 15).
3. **AC3, pass.** Quantity 21 from Main (holds 20): 409 not_enough_stock, "20 left, 21 needed". Stock unchanged.
4. **AC4, pass.** From 1 to 1: 400 invalid_input, "From and to must be different warehouses".
5. **AC5, pass.** Quantity "1" (string), 0, 1.5, 1000001, a missing quantity, and productId 0: each 400 invalid_input. Nothing changed.
6. **AC6, pass.** North set to 999995, then 10 moved from Main to North: 400 invalid_input, "Destination warehouse would hold more than 1000000 pieces". Stock unchanged (Main 20, North 999995).
7. **AC7, pass.** productId 999999: 404 "Product not found". fromWarehouseId 999999 and toWarehouseId 999999: each 404 "fromWarehouseId or toWarehouseId names no warehouse".
8. **AC8, pass.** Quantity 1 from East (no count row): 409, "0 left, 1 needed".
9. **AC9, pass.** North reset to 15. Main->North 5 and North->Main 5 sent together: both 201. Total 35 before and after. The simultaneous cases with and without existing rows also passed in the test suite (test-output.txt).
10. **AC10**: read, not an end to end request. `docs/api.md` has the `## Transfers` section and the error table rows. Not counted below.
11. **AC11**: read, not an end to end request. `test-output.txt`: 524 tests passed, including the products.stock guard. Not counted below.

Screenshot: `review-e2e-1.png` (the home page, Overview, shows the app is up). Context only, not a criterion, not counted.

Counts: AC1 to AC9 exercised, 9 passed, 0 failed.
