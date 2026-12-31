# End to end check: shipped-order count of a warehouse (issue-245, PR 247)

The app was running at http://127.0.0.1:3000. The change adds one API route and no page, so no screenshot was taken.

## Criterion by criterion

1. Count of shipped orders of the warehouse: **pass** by test "counts only the shipped orders of the warehouse, not drafts, placed or cancelled ones" (test/warehouse-order-count.test.ts). Not a live check: the running app holds no shipped orders for the warehouse.
2. Draft, placed and cancelled orders not counted: **pass** by the same test (the setup holds one of each).
3. Warehouse without orders answers 0: **pass** by test "answers 0 for a warehouse without orders".
4. Unknown id answers 404 not_found: **pass** live. `GET /api/warehouses/999999/order-count` answered 404 `not_found` ("Warehouse not found"). A malformed id `abc` answered 404 `not_found`, as `GET /api/warehouses/abc` does.
5. Roles: **pass** live.
   - `GET /api/warehouses/1/order-count` with the admin session: 200 `{"count":0}`.
   - With the staff session: 200 `{"count":0}`.
   - With the customer session: 403 `not_allowed`.
   - With no session: 401 `sign_in_required`.

Requests sent: 6 live count checks above, plus comparison requests to `GET /api/warehouses` and `GET /api/warehouses/1` and `GET /api/warehouses/999999` for the same answers. All behaved as the spec requires.
