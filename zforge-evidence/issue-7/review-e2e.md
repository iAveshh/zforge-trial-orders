# End to end review: issue-7 (PR 15)

The app was running at http://127.0.0.1:3000 (the log shows "Order desk on http://127.0.0.1:3000"), so the checks below were run against it with `review http` and `review screenshot`.

Test data created in the review app's database: customer 1 "Ann Alpha" (with orders 1, 2 and 3), customer 2 "<b>Ben</b> Beta" (with order 4, created after the first empty-page check).

| # | Criterion | Check | Result |
|---|-----------|-------|--------|
| 1 | Customer page returns 200 HTML | GET /customers/1 and /customers/2 | pass |
| 2 | Name and email shown | GET /customers/1 and /customers/2; review-e2e-1.png | pass |
| 3 | Address joined with ", " | GET /customers/1 ("1 Quay Street, Portsmouth, PM1 2AB, United Kingdom"); /customers/2 with addressLine2 | pass |
| 4 | Orders newest first | GET /customers/1 lists /orders/3, /orders/2, /orders/1 | pass |
| 5 | No other customer's orders | GET /customers/1 does not list /orders/4 (customer 2's order) | pass |
| 6 | Order links to /orders/<id> | GET /customers/1 and /customers/2 hrefs | pass |
| 7 | Customers list names link to the page | GET /customers; review-e2e-2.png | pass |
| 8 | No-orders sentence, status 200 | GET /customers/2 before order 4 existed | pass |
| 9 | Unknown id gives 404 Not found | GET /customers/999999 | pass |
| 10 | Invalid ids give 404, not 500 | GET /customers/abc, /customers/0, /customers/01, /customers/2147483648 | pass |
| 11 | Existing behaviour unchanged | GET /api/customers (200, same fields), GET /orders (200) | pass |

Criteria 12 and 13 (`bash scripts/test.sh` and `npm run build`) are not end to end checks; they were verified from zforge's trusted run in `test-result.json` (exit 0) and `test-output.txt`.

Evidence files: `review-e2e-1.png` (customer 1 page, shows the name, email, address and three orders), `review-e2e-2.png` (customers list).

Totals: 11 passed, 0 failed.
