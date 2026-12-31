# End to end check: GET /api/warehouses/:id/order-count

Run against the app at http://127.0.0.1:3000 with the api use. No screenshots: the change has no page.

| # | Request | Signed in as | Answer | Result | Criterion |
|---|---------|--------------|--------|--------|-----------|
| 1 | GET /api/warehouses | admin | 200, lists warehouse 1 (Main) | pass | context |
| 2 | GET /api/warehouses/1/order-count | admin | 200 `{"count":0}` | pass | 5 |
| 3 | GET /api/warehouses/1/order-count | staff | 200 `{"count":0}` | pass | 5 |
| 4 | GET /api/warehouses/1/order-count | customer | 403 `not_allowed` | pass | 5 |
| 5 | GET /api/warehouses/1/order-count | no session | 401 `sign_in_required` | pass | 5 |
| 6 | GET /api/warehouses/999999/order-count | admin | 404 `not_found` | pass | 4 |
| 7 | GET /api/warehouses/abc/order-count | admin | 404 `not_found` | pass | 4 (malformed id) |

The review database holds no shipped orders, so the live count is 0. The non-zero count (2 shipped orders beside draft, placed and cancelled ones) and the count of 0 for a new warehouse are checked by the test file `test/warehouse-order-count.test.ts`, which passed in the trusted test run. Criteria 1, 2 and 3 are verdict `met` by test.

Passed: 7. Failed: 0.
