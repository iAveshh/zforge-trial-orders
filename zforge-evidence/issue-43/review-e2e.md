# End to end review, issue-43 (round 3)

The app ran at http://127.0.0.1:3000 (`/health` returned 200 with database and invoice service ok). Requests were sent with `node .zforge/zforge.mjs review http`. Product 1 (RV-1) and warehouses Main (1), North (2), East (3) were used. Counts were restored to Main 10, North 25, East 0 at the end of the run, after the checks (the cap check set North to 999995 and then restored it).

No screenshot was taken: no criterion needs a page, and no page for transfers exists (the spec has no user interface).

| Criterion | Request(s) | Result |
|---|---|---|
| 1 | POST /api/transfers 1->2 qty 10 | pass: 201; Main 20->10, North 15->25 |
| 2 | same 201 body | pass: body has productId, from/to warehouse ids, quantity, both counts after the move |
| 3 | POST 1->2 qty 11 (Main holds 10) | pass: 409 not_enough_stock, counts unchanged |
| 4 | POST 1->1 qty 1 | pass: 400 invalid_input |
| 5 | qty "1", 0, 1.5, 1000001, missing quantity, productId 0 | pass: each 400 invalid_input, counts unchanged |
| 6 | North set to 999995, POST 1->2 qty 10 | pass: 400 invalid_input (destination cap), counts unchanged |
| 7 | productId 999999; fromWarehouseId 999999; toWarehouseId 999999 | pass: each 404 not_found |
| 8 | POST 3->1 qty 1 (East has no count) | pass: 409 not_enough_stock, "0 left" |
| 9 | POST 1->2 qty 5, then POST 2->1 qty 5 (sequential) | pass: both 201, total 35 before and after. Simultaneous opposite transfers are covered by test/transfers.test.ts (20 rounds, rows present and absent), which passed in zforge-evidence/issue-43/test-output.txt |
| 10 | docs/api.md | pass: ## Transfers section and the three error-table rows (no request) |
| 11 | test suite | pass: 524 tests, exit 0, test-result.json exitCode 0 (no request) |

Totals: 9 criteria exercised by request, 2 checked from files and the trusted test output.
