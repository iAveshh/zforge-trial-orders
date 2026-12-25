# End to end checks: issue-91 (PR 122)

App: http://127.0.0.1:3000 (ready, signed-in sessions from the app log, used only through `review http`). The app holds 0 orders, so multi-page rows can only be checked by the tests.

| # | Request | Result | Criteria | Evidence |
|---|---------|--------|----------|----------|
| 1 | GET /orders (admin) | pass: 200, empty table, no paging links, header sort links without page | 1, 7, 10 | live HTTP response |
| 2 | GET /orders?page=2 (customer) | pass: 200, customer view, First page and Previous to /orders, no other customer's rows | 5, 8 | live HTTP response |
| 3 | GET /orders?page=99 (admin) | pass: 200, empty table, First page to /orders, no Previous | 5 | live HTTP response |
| 4 | GET /orders?page=abc (admin) | pass: 200, empty table, First page only, no Next | 6 | live HTTP response |
| 5 | GET /orders?page=0 (admin) | pass: 200, empty table, First page only | 6 | live HTTP response |
| 6 | GET /api/orders (admin) | pass: 200, {"orders":[]} | 9 | live HTTP response |
| 7 | GET /api/orders.csv (admin) | pass: 200, text/csv, header row | 9 | live HTTP response |
| 8 | screenshot /orders?page=2 | not a check: the browser step carries no session, so it saved the sign-in page (review-e2e-1.png). The list layout was checked through the HTML of requests 1 to 5 instead. | - | review-e2e-1.png |

Not checked live (0 orders in the app): 51 to 100 rows and the Next link (criteria 2, 4), page 4 with Previous to page 3 (criterion 5), the sort+page request (criterion 3, two query parameters cannot be sent), a customer's paged rows (criterion 8), and the repeated `page` value (criterion 6). These rest on the passing tests in test-output.txt and on the code read in src/orders/paging.ts, pages.ts and routes.ts.

Failed: 0. Passed: 7 requests.
