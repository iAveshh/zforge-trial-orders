# End to end review, round 4 (issue-43, PR 68)

App checked at http://127.0.0.1:3000 (`/health` answered 200: database ok, invoice service ok). Requests were sent with `node .zforge/zforge.mjs review http`. Test data was created in the running app: product 1 (RV-9), warehouses Main (1), North (2), East (3). No browser screenshot was taken: the change adds no page.

| Criterion | Check | Result |
|---|---|---|
| 1 | Main 20 -> 10 and North 15 -> 25 after a 10 move; 201 | pass |
| 2 | 201 body has productId, both warehouse ids, quantity and both counts after the move | pass |
| 3 | Move of 31 from Main (20 left): 409 not_enough_stock, Main still 20 | pass |
| 4 | from 1 to 1: 400 invalid_input, no change | pass |
| 5 | quantity "1" -> 400; quantity 0 -> 400 | pass |
| 6 | North at 999995, move of 10 into it: 400 destination cap, counts unchanged | pass |
| 7 | productId 999999 -> 404 Product not found; fromWarehouseId 999999 and toWarehouseId 999999 -> 404; counts unchanged | pass |
| 8 | East with no stock row, move of 1: 409 "0 left" | pass |
| 9 | Main->North 5 and North->Main 5 sent together: both 201; total 25 before and after | pass |
| 10 | docs/api.md read: Transfers section and the three error-table rows (no request) | pass |
| 11 | zforge-evidence/issue-43/test-output.txt: suite exit 0, 553 passed, products.stock guard test passed; build exit 0 | pass |

Evidence: the request results above, and the test output file `zforge-evidence/issue-43/test-output.txt`.
