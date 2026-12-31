# End to end check: the warehouse of an order

The app ran at the ready address. Requests were sent with `review http`; no screenshot was needed because the change adds no page. Accounts are the review accounts from the app log.

## Criteria

- **Criterion 1 (200 with id, name, city, phone):** pass. Admin, `GET /api/orders/1/warehouse` on placed order 1 answers 200 with id 2, name Review East, city Harwick, phone and hours. The API document and the spec name four fields; the approver accepted five (d-hours).
- **Criterion 2 (unknown order gets the same 404):** pass. `GET /api/orders/999999/warehouse` answers 404 `not_found` "Order not found", the same as `GET /api/orders/999999`.
- **Criterion 3 (staff gets the answer for any order):** pass. Staff, `GET /api/orders/1/warehouse` answers 200 with the same body as admin.
- **Criterion 4 (customer gets 403, also for its own order):** pass. The customer owns placed order 1 and gets 403 `not_allowed`.
- **Criterion 5 (document row):** pass by test, not live. The test `has an Orders row for the call that names its 404 and 403 answers` passed in zforge's run.

## Other checks

- No session: 401 `sign_in_required`.
- Draft order (not placed yet): 404 `not_found` "Warehouse not found", as the spec says.

Review data written to the review database: warehouse 2, product 1, stock for product 1 in warehouse 2, draft and placed order 1 with one line. The database is thrown away after the review.
