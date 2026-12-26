# End to end checks

Data: customer 1 without orders, customer 2 with orders 1 and 3, customer 3 with order 2. Requests used the staff session unless stated.

- Criterion 1: pass. `GET /customers` answered 200 with `Last order` as the last header cell.
- Criterion 2: pass. Customer 2 showed 2026-12-26 linked to `/orders/3`, its newest order; `GET /orders/3` answered 200. The UTC day boundary and equal creation times cannot be set up through the app; passing tests cover them.
- Criterion 3: pass. Customer 1 showed `none`, with no link.
- Criterion 4: pass. Customers 2 and 3 were each linked only to their own order.
- Criterion 5: pass. Order 3 was shown as a draft, and still after `POST /api/orders/3/cancel` answered 200.
- Criterion 6: not exercised on the app, which does not show its queries. A passing test covers it.
- Criterion 7: pass. `GET /api/customers` answered 200 with nine fields per customer and no order data; the page kept its columns, row order and form.
- Criterion 8: pass. `GET /customers` with the customer session answered 403 `not_allowed`.

Load: 50 `GET /customers` and 50 `POST /api/orders` at once gave 50 times 200 and 50 times 201, slowest 251 ms. All 50 orders were there afterwards, and the page linked the newest one.

Screenshot: `review-e2e-1.png` shows the sign-in page, because the screenshot command sends no session. The layout of the customers page was not checked visually.
