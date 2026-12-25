# End to end review, issue-94 (PR #125)

The app at http://127.0.0.1:3000 was up (its health check was the ready address). The review database was empty when this round started (no orders; one customer, Review customer). I created test data through the API with the admin session from `zforge-work/e2e/app.log`: customers Miller & Sons (2), Ann Mill (3), Smith (4), a_b Ltd (5), axb Ltd (6), 100% Pure (7), one order for each, and one order for the Review customer (7). The database is thrown away after the review.

Sessions used: admin (review-admin) for staff checks, customer (review-customer, customer 1) for customer checks. Screenshot: the screenshot command sends no cookie, so `review-e2e-1.png` shows the sign-in page; the form is checked from the HTML responses.

## Checks

| # | Request | Result | Criteria |
|---|---|---|---|
| 1 | admin GET /orders?customer=mill | pass: #2 Ann Mill, #1 Miller & Sons only; form value "mill"; sort and status links carry customer=mill | 1, 3, 6 |
| 2 | admin GET /orders?customer=MILL | pass: same two rows | 2 |
| 3 | admin GET /orders?customer=a_b | pass: only #4 a_b Ltd | 5 |
| 4 | admin GET /orders?customer=100%25 | pass: only #6 100% Pure | 5 |
| 5 | admin GET /orders?customer=%20%20 | pass: all 7 orders, value "" | 4 |
| 6 | customer GET /orders?customer=Miller | pass: no rows, value "Miller" | 7 |
| 7 | customer GET /orders?customer=review | pass: only #7 Review customer, value "review" | 7 |
| 8 | admin GET /api/orders?customer=mill | pass: all 7 orders | 9 |
| 9 | admin GET /api/orders.csv?customer=mill | pass: all 7 CSV rows | 9 |
| 10 | admin GET /orders?customer=%22%3C%3Cscript%3E | pass: value escaped (&quot;&lt;&lt;script&gt;), no script in page | 3 |
| 11 | admin GET /orders?customer=%00 | pass: 200, empty list, no server error | (robustness) |
| 12 | screenshot /orders?customer=mill (review-e2e-1.png) | sign-in page only, no cookie sent | none |

Not exercised end to end (cannot be sent through `review http`, since `&` is refused): a request that combines `sort` with `customer` (AC 6), and a repeated `customer` parameter (AC 8). AC 6 is checked by the sort links in checks 1 and 10 and by the suite; AC 8 by the code (`search.ts`) and the suite.

Totals: 11 checks passed, 0 failed.
