# End to end review: issue-91 (PR 122)

The app was up at http://127.0.0.1:3000 (`/health` returned 200, database and invoice service ok). Requests were sent with `node .zforge/zforge.mjs review http` using the signed-in Cookie headers from the app log. The app holds no orders, so the multi-page rows were not visible live; those criteria rest on the passing tests named below. No screenshots were taken.

## Requests sent

| # | Request | Result | Pass or fail |
|---|---------|--------|--------------|
| 1 | GET /orders (admin) | 200, empty table, no paging links | pass (criteria 1, 7) |
| 2 | GET /orders?page=2 (admin) | 200, empty table, First page and Previous to /orders | pass (criterion 2, empty-page branch) |
| 3 | GET /orders?page=99 (admin) | 200, empty table, First page to /orders, no Previous | pass (criteria 4, 5) |
| 4 | GET /orders?page=abc (admin) | 200, empty table, First page to /orders, no Next | pass (criterion 6) |
| 5 | GET /orders (customer) | 200, customer view, no New order link, no paging links | pass (criterion 8, empty list) |
| 6 | GET /orders?page=2%26page=3 (customer; the value is read as one invalid page) | 200, empty table, First page to /orders | pass (criterion 6) |
| 7 | GET /api/orders (admin) | 200, `{"orders":[]}` | pass (criterion 9) |
| 8 | GET /api/orders.csv (admin) | 200, text/csv, header row | pass (criterion 9) |

The header sort links (criterion 10) were read from the page returned by request 3: `/orders?sort=customer`, `/orders?sort=date` and `/orders?sort=total`, with no page.

## Not exercised live

- `/orders?sort=total&page=2` past the last page: a request cannot carry two query parameters (a literal `&` is refused, and `%26` is read as part of a value). An attempt that used `%26` as a separator was a malformed request and is not counted. Criterion 3 rests on test `pages the total sort and keeps the sort in its page links`.
- Multi-page rows (51 to 120 orders), Next and Previous links on pages with rows, and the customer's own rows across pages: the app has no orders and the review commands cannot create 120 of them. These rest on the passing tests in `test/orders-paging.test.ts` and `test/orders-page-links.test.ts` (criteria 1 to 5, 8).

Counts are in `e2e.json`: 8 passed, 0 failed.
