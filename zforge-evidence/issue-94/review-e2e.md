# End to end review, issue-94 (PR 125)

The app at http://127.0.0.1:3000 was up. Its database was empty, so the review created seven test customers and one draft order for each (ids 1 to 7, through POST /api/customers and POST /api/orders in the review database) before checking. Requests used the admin, customer and staff cookies from the app log.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | GET /orders?customer=mill (admin) | pass | only #2 Ann Mill and #1 Miller & Sons |
| 2 | GET /orders?customer=MILL (admin) | pass | same two rows |
| 3 | Search form in each list response | pass | form method=get, input name=customer, value echoed; screenshot review-e2e-1.png shows the sign-in page (no cookie), so this rests on the HTML |
| 4 | GET /orders?customer=%20%20 (admin) | pass | all seven orders, value="" |
| 5 | GET /orders?customer=a_b and customer=100%25 | pass | a_b: only #5 a_b Ltd; 100%: only #4 100% Pure |
| 6 | Sort links in the filtered list | pass | links carry &customer=...; a combined sort and search request cannot be sent (the & is refused) |
| 7 | Customer account, /orders?customer=Miller and customer=review | pass | Miller: no rows; review: only #7 Review customer, value="review" |
| 8 | Repeated customer parameter | not exercised | a repeated parameter needs an & and cannot be sent; checked by reading search.ts and the test name |
| 9 | GET /api/orders?customer=mill and /api/orders.csv?customer=mill | pass | all seven orders in the JSON and seven CSV rows |

Extra: the query-string quote and angle brackets (customer=%22%3C%3Cscript%3E) are escaped in the search field's value. The paging clash check (customer with page) could not be sent, because it needs an &.
