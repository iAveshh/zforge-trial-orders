# End to end review: issue-238 (PR 241)

The app ran at http://127.0.0.1:3000. The database is thrown away, so the review created one draft order (order 1, customer 1). No placed order exists in it, so the 200 answer was not repeated live.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | Placed order gives 200 with four fields | pass by test | test "answers the warehouse of a placed order to an admin account, with exactly four keys" passed |
| 2 | Unknown order gives the same 404 as the order | pass live | `GET /api/orders/999999/warehouse`: 404 `not_found`, "Order not found"; `GET /api/orders/999999`: the same body |
| 3 | Admin and staff get the answer for any order | pass by test, checked live for a draft | staff and admin on draft order 1: 404 "Warehouse not found"; placed-order 200 is covered by the passing staff test |
| 4 | Customer gets 403 `not_allowed`, also for its own order | pass live | `GET /api/orders/1/warehouse` with the customer session (its own order): 403 `not_allowed` |
| 5 | docs/api.md lists the call in the Orders table | pass by test | test "has an Orders row for the call that names its 404 and 403 answers" passed |

Also checked live:
- Draft order 1, admin and staff: 404 `not_found`, "Warehouse not found" (the decision approved with the spec).
- No session: 401 `sign_in_required`.
