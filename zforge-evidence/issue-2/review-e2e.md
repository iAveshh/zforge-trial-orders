# End to end review: issue-2 (PR 3)

App: http://127.0.0.1:3000 (running; /health ready). Tools used: `review http` (api) and `review screenshot` (browser).

Test data created through the app API: customer 1, product 1 (REV-1, 10.00, 20% tax), orders 1 to 4 (draft, placed, shipped with invoice INV-2026-00001, cancelled).

| Check | Criteria | Result | Evidence |
|---|---|---|---|
| GET /orders/1, draft: Net, with shipping 27.50, Tax 4.00, Total 31.50 | 1, 2, 3, 4, 5 | pass | HTTP 200, review-e2e-1.png |
| GET /orders/2, placed: same three amounts, no invoice link | 1, 2, 5 | pass | HTTP 200 |
| GET /orders/3, shipped with invoice: same three amounts, invoice link | 1, 5, 6 | pass | HTTP 200, review-e2e-2.png |
| GET /orders/4, cancelled: same three amounts | 1, 5 | pass | HTTP 200 |
| POST /api/orders/3/invoice: net 2750, tax 400, total 3150 | 6 | pass | HTTP 201 |
| GET /invoices/1: same figures as order 3 page | 6 | pass | HTTP 200 |
| GET /orders: list renders | 8 | pass | HTTP 200 |
| Order page renders while the invoice service is down | 7 | not run end to end (the review tool cannot stop the invoice service); covered by the test in test-output.txt | n/a |

Screenshots: review-e2e-1.png (draft order 1), review-e2e-2.png (shipped order 3). Both show the summary below the lines table with the three labels.

Not checked: the narrow-screen layout (the spec lists it as a risk; the viewport was not changed).
