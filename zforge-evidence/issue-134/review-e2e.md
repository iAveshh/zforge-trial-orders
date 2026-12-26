# End to end checks, issue-134

App at http://127.0.0.1:3000, used through the API and pages with the review sessions. Data made for this: customers 2 and 3, orders 1 and 3 (customer 2) and order 2 (customer 3). Customer 1 had no orders.

1. Column `Last order`: pass. GET /customers (staff) answered 200, with `Last order` as the last header cell.
2. Newest order, UTC day, link: pass. Customer 2 showed 2026-12-26 linked to /orders/3, and GET /orders/3 answered 200. All orders were made on one day, so equal creation times and the UTC day boundary are shown by the tests only.
3. `none` without a link: pass. Customer 1 showed `none`.
4. No order of another customer: pass. Customers 2 and 3 were each linked to their own order.
5. Draft and cancelled orders count: pass. Order 3 was shown as a draft, and still after POST /api/orders/3/cancel answered 200.
6. One query for all customers: not exercised here, because queries cannot be counted from outside. Shown by the test "reads the last orders with one query, however many customers there are".
7. Unchanged parts: pass. GET /api/customers answered 200 with the same nine fields and no order data. The page kept its other columns and the add form, and its rows were in the same order as the API.
8. Customer account refused: pass. GET /customers with the customer session answered 403 not_allowed.

Load: 50 GET /customers and 50 POST /api/orders sent at once gave 50 times 200 and 50 times 201, slowest 183 ms. All 50 orders were there afterwards, and the page linked the newest, /orders/53. Not measured with 10,000 customers.

Screenshot: `review-e2e-1.png` shows the sign-in page, because the screenshot command sends no session. The layout of the customers page was therefore not checked by eye.
