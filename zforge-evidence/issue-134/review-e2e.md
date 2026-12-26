# End to end checks

Run against http://127.0.0.1:3000 with the staff session unless stated. Test data: customer 1 (no orders), customer 2 (orders 1 and 3), customer 3 (order 2, then 50 more from the burst).

1. Pass. `GET /customers` answered 200 with `Last order` as the last header cell.
2. Pass, in part. Customer 2 showed `2026-12-26` linked to `/orders/3`, the newer of its two orders, and `GET /orders/3` answered 200. Creation times cannot be set through the app, so the UTC day boundary and equal times are shown by the tests only.
3. Pass. Customer 1 showed `none` with no link.
4. Pass. Customer 2 linked to `/orders/3`, customer 3 to `/orders/2`, customer 1 showed `none`.
5. Pass. Order 3 was shown as a draft, and still after `POST /api/orders/3/cancel` answered 200 with status `cancelled`.
6. Not exercised end to end: the number of queries is not visible from outside. The test "reads the last orders with one query, however many customers there are" shows it.
7. Pass. `GET /api/customers` answered 200 with the nine existing fields; the page has the same row order, the existing columns and the add form.
8. Pass. With the customer session `GET /customers` answered 403 `not_allowed`, with no customer data.

Load: 50 `GET /customers` and 50 `POST /api/orders` at once gave 50 times 200 and 50 times 201, slowest 232 ms, no 5xx or timeout. All 50 orders were there afterwards, and the page linked the newest one. The load time with about 10,000 customers was not measured.

Screenshot: `review-e2e-1.png` shows the sign-in page, because the screenshot command sends no session. It is not evidence for any criterion, and the layout of the new column was not checked by eye.
