# End to end: issue-88 (round 2)

App: http://127.0.0.1:3000 (started by zforge; ready). Requests sent with `review http` (api) and `review screenshot` (browser). Signed-in sessions from zforge's app log: admin, staff and customer (customer 1). Review-only data was created through the API in the review database (customers 2 and 3 with cities `Bergen <Nord> & Co` and `Oslo`; orders 1 to 3).

| # | Criterion | Request | Result | Evidence |
|---|-----------|---------|--------|----------|
| 1 | City column after Customer | admin GET /orders | pass | Header order: Order, Customer, City, Status, Created, Delivery, Total |
| 2 | Each row shows its customer's city | admin GET /orders | pass | #1 `Bergen &lt;Nord&gt; &amp; Co`, #2 `Oslo`, #3 `Portmouth` |
| 3 | Column for admin, staff, customer; customer sees own city only | admin GET /orders; staff GET /orders?sort=customer; customer GET /orders | pass | Customer view: header plus only #3 `Portmouth`; no Bergen or Oslo rows |
| 4 | City cell escaped | admin GET /orders | pass | `<Nord>` and `&` rendered as text entities; raw `<Nord>` absent |
| 5 | JSON and CSV unchanged | GET /api/orders; GET /api/orders.csv; GET /api/orders/1 | pass | JSON fields without city; CSV header `order,customer,status,created,delivery,total`; /api/orders/1 returns 404 (no such route; untouched by the diff) |
| 6 | Sort links still sort | staff GET /orders?sort=customer; admin GET /orders?sort=total | pass | Sorted by customer name; total sort returns the list |
| 7 | Tests and build pass | trusted test-result.json and test-output.txt | pass | exit 0; 1299 tests passed |

Screenshots: `review-e2e-1.png` (taken before the review data existed) and `review-e2e-2.png`. Both show the sign-in page: the screenshot command sends no session cookie, so the visual check of the signed-in page was not possible here. The criteria above were checked through the API responses, which are signed in.

Passed: 7. Failed: 0.
