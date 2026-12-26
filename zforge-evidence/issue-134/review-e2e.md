# End to end checks

Run against http://127.0.0.1:3000 with the made-up admin, staff and customer sessions. Test data: customer 1 without orders, customer 2 with orders 1 and 3, customer 3 with order 2.

1. Column `Last order`: pass. `GET /customers` answered 200 to admin and staff, with the header last in the table.
2. Newest order, date and link: pass for what could be tried. Customer 2 showed `2026-12-26` linked to `/orders/3`, and that page answered 200. Creation times cannot be set through the app, so the UTC day edge, a newest order with a lower id, and equal times rest on the passing tests in `test/customers-last-order.test.ts`.
3. Customer without orders: pass. Customer 1 showed `none` with no link.
4. No order of another customer: pass. Customers 2 and 3 each showed their own order.
5. Draft and cancelled orders count: pass. Order 3 was shown as a draft, and still after it was cancelled.
6. One query for all customers: not checked on the app, which does not show its queries. Shown by the passing test "reads the last orders with one query, however many customers there are".
7. Unchanged parts: pass. `GET /api/customers` answered 200 with the same nine fields per customer; the page kept its other columns, the row order and the form.
8. Customer account refused: pass. `GET /customers` answered 403 `not_allowed`.

Load: 50 `GET /customers` and 50 `POST /api/orders` at once gave 50 times 200 and 50 times 201, slowest 167 ms.

Not checked: how the signed-in page looks in a browser. The screenshot command sends no session, so `review-e2e-1.png` shows the sign-in page. The page was also not tried with about 10,000 customers.
