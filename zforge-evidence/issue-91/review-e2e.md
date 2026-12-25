# End-to-end review: issue-91 (PR 122)

App: http://127.0.0.1:3000 (started by zforge; the app log lists the review accounts). The app holds no orders, so multi-page results were checked by the passed tests, not live.

Requests sent with `review http` (admin, customer as noted):

| Criterion | Request | Result | Pass/fail |
|---|---|---|---|
| 1 | GET /orders (admin) | 200, empty table, no paging links | pass (50-row case by test) |
| 2 | GET /orders?page=2 (admin) | 200, empty table, First page and Previous | pass (50/50/20 rows by test) |
| 3 | two-parameter URL | not sent: `&` is refused by the tool | pass by test only |
| 4 | GET /orders?page=99 (admin); GET /orders?page=2 (customer) | Previous shown only where the page exists | pass (Next and Previous by test) |
| 5 | GET /orders?page=99 (admin) | 200, empty table, First page only, no Previous | pass (page 4 with 120 orders by test) |
| 6 | GET /orders?page=0, ?page=abc (admin), ?page=0 (customer) | 200, empty table, First page, no Next | pass (repeated and 2.0 by test) |
| 7 | GET /orders (admin, 0 orders) | 200, empty table, no First page | pass |
| 8 | GET /orders?page=2 (customer) | 200, no rows of other customers; app has no page 2 | pass (60 vs 5 orders by test) |
| 9 | GET /api/orders; GET /api/orders.csv (admin) | 200, all orders (none exist); CSV header row | pass (120 orders by test) |
| 10 | headers of the pages above; GET /orders?status=placed | sort links carry no page; status kept | pass |

Also checked for the merged ticket issue-89 (status filter): GET /orders?status=placed shows the Placed label as plain text, and its sort links keep `status=placed`; GET /orders?status=unknown shows the full list. No clash found.

Screenshot: `review-e2e-1.png` (`/orders?page=99`) shows the sign-in page, not the list. The screenshot command sends no session cookie, so it does not show the list. The live checks above used `review http` with the review session cookies.

Counts: 10 criteria passed, 0 failed.
