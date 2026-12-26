# End to end checks

Requests were sent with the review staff session unless noted. Setup: customer 1 had no orders, customer 2 had orders 1 and 3, customer 3 had order 2.

- Criterion 1: pass. `GET /customers` answered 200 with `Last order` as the last header cell.
- Criterion 2: pass for the date, the link and the newest of two orders. Customer 2 showed `2026-12-26` linked to `/orders/3`, and `GET /orders/3` answered 200. Equal creation times and the UTC day boundary cannot be set through the app; tests cover them.
- Criterion 3: pass. Customer 1 showed `none` with no link.
- Criterion 4: pass. Customer 2 linked to `/orders/3`, customer 3 to `/orders/2`, customer 1 to nothing.
- Criterion 5: pass. Order 3 was shown as a draft, and again after `POST /api/orders/3/cancel` answered 200 with status `cancelled`.
- Criterion 6: not exercised end to end, because the app does not show its query count. The test "reads the last orders with one query, however many customers there are" covers it.
- Criterion 7: pass. `GET /api/customers` answered 200 with the same nine fields per customer; the page kept the other columns, the row order of the API and the add form.
- Criterion 8: pass. `GET /customers` with the customer session answered 403 `not_allowed`.

Load: 50 `GET /customers` and 50 `POST /api/orders` sent at once gave 50 times 200 and 50 times 201, slowest 248 ms. Afterwards customer 3 had all 50 new orders and the page linked the newest, `/orders/53`.

Browser: `review-e2e-1.png` shows the sign-in page, because the screenshot command has no session. The layout of the new column was therefore not checked visually.
