# End to end: the warehouse of an order (issue-238)

The app ran at http://127.0.0.1:3000. The change is an API call only: no page was changed, so no screenshot was taken. I made review data through the API: a product (REV-1), 10 units stocked in warehouse 1 (Main), and order 1 for customer 1, placed from warehouse 1.

| # | Check (request) | Expected | Result | Pass or fail |
|---|---|---|---|---|
| 1 | Admin: `GET /api/orders/1/warehouse` on the placed order | 200, keys id, name, city, phone | 200 `{"id":1,"name":"Main","city":"Millbrook","phone":""}` | pass (criterion 1) |
| 2 | Admin: `GET /api/orders/999999/warehouse` | 404 not_found, same as the order call | 404 not_found "Order not found"; `GET /api/orders/999999` gives the same body | pass (criterion 2) |
| 3 | Staff: `GET /api/orders/1/warehouse` on the placed order | 200, same body as admin | 200, same body | pass (criterion 3) |
| 4 | Customer: `GET /api/orders/1/warehouse` on its own placed order | 403 not_allowed | 403 not_allowed | pass (criterion 4) |
| 5 | Admin: `GET /api/orders/1/warehouse` on the draft order, before placing | 404 not_found "Warehouse not found" | 404 not_found "Warehouse not found" | pass (spec decision: draft has no warehouse) |
| 6 | No session: `GET /api/orders/1/warehouse` | 401 sign_in_required | 401 sign_in_required | pass (gate) |

Criterion 5 (docs/api.md) is not an end to end check: it is proved by the test "has an Orders row for the call that names its 404 and 403 answers" (`test/order-warehouse-read.test.ts`), which passed in zforge's test run.

Totals: 6 passed, 0 failed.
