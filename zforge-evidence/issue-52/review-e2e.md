# End to end: issue-52 (PR 56)

The app was running at http://127.0.0.1:3000 (zforge started it; no start failure was recorded). Requests were sent with `node .zforge/zforge.mjs review http`. No browser screenshot was taken: the spec adds no web page, so the API was enough for every criterion.

Setup on the running app: product 1 (stock 10), customer 1, draft order 1 with one line of 2, draft order 2.

| # | Check | Criterion | Result | Evidence |
|---|---|---|---|---|
| 1 | GET /api/emails before any order: 200, `{"emails":[]}` | 8 | pass | request output |
| 2 | Add a line to draft order 1 (201), then GET /api/emails: still empty | 4 | pass | request output |
| 3 | POST /api/orders/1/place (200), then GET /api/emails: one row for order 1, to review.customer@example.com, subject 'Order 1 has been placed', status waiting | 1 | pass | request output |
| 4 | POST /api/orders/1/ship with carrier Northern Freight and code NF-REV-0002 (200), then GET /api/emails: one more row, body names carrier and tracking code, status waiting | 2 | pass | request output |
| 5 | GET /api/emails: HTTP 200, JSON `{"emails":[...]}`, items have exactly id, orderId, to, subject, body, status | 5, 6 | pass | request output |
| 6 | Ordering: id 2 (shipped) listed before id 1 (placed) | 7 | pass | request output |
| 7 | POST /api/orders/2/cancel on a draft (200), then GET /api/emails: still 2 rows | 4 | pass | request output |
| 8 | POST /api/orders/1/ship again: 409 wrong_status, GET /api/emails unchanged | 3 | pass | request output |

Totals: 8 passed, 0 failed.

Not exercised over HTTP: the rollback when an e-mail insert itself fails (criterion 3, second half). It cannot be forced through the API. It is covered by the passing tests 'rolls back the placing...' and 'rolls back the shipping, the stock and the shipment...' in zforge-evidence/issue-52/test-output.txt.
