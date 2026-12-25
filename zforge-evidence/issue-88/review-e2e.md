# End to end review: issue-88 (PR 109)

App checked at http://127.0.0.1:3000 with `review http` (api) as admin, staff and customer sessions from the app log. The app's database was empty, so I added two test customers (ids 2 and 3, one city `Bergen <Nord> & Co`, one `Oslo`) and one order for each, plus one order for the review customer (id 1, Portmouth). These exist only in the review database.

`review screenshot /orders` (review-e2e-1.png) shows the sign-in page: the browser is not signed in. It is not evidence for any criterion; the API checks below are.

## Criteria

1. City column after Customer: PASS. GET /orders (admin) header order: Order, Customer, City, Status, Created, Delivery, Lines, Total.
2. City cell shows the order's customer city: PASS. Admin rows: #1 Bergen Buyer `Bergen &lt;Nord&gt; &amp; Co`, #2 Oslo Buyer `Oslo`, #3 Review customer `Portmouth`.
3. City for admin, staff and customer: PASS. Admin and staff (GET /orders, GET /orders?sort=customer) show City with all rows. Customer account (customer 1) shows City with only #3 Portmouth; the Bergen and Oslo rows are absent.
4. Escaping: PASS. `Bergen <Nord> & Co` is shown as `Bergen &lt;Nord&gt; &amp; Co`; the raw `<Nord>` is not in the body.
5. JSON and CSV unchanged: PASS. GET /api/orders returns the same fields and no city; GET /api/orders.csv header is `order,customer,status,created,delivery,total`; GET /api/orders/1 is 404 (no such route; the code path is untouched).
6. Sort links: PASS. GET /orders?sort=customer orders the rows by customer name. GET /orders?sort=total and ?sort=date return 200 with rows; all totals are equal here, so the order shown is the newest-first tie-break.
7. Test and build: PASS on the trusted result (test-result.json, exit 0; test-output.txt, 1305 tests passed). Not re-run here.

Totals: 7 passed, 0 failed.
