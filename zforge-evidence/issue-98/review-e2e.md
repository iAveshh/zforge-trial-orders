# End to end: issue-98 (PR 115)

App: http://127.0.0.1:3000 (started by zforge; it answered at /health). Requests sent with `node .zforge/zforge.mjs review http`, using the review accounts from the app log. Browser screenshots are from a session with no sign-in, so they show the sign-in page; the page checks below use the HTML from `review http`.

## Criterion by criterion

- **1. POST /api/orders with a source creates it.** PASS. `POST /api/orders` with `source: "email"` -> 201, `"source":"email"` (order 1). phone and web: covered by the passing test 'keeps the source %s'.
- **2. Absent or null source means phone.** PASS. Without `source` -> 201, `phone` (order 2). With `source: null` -> 201, `phone` (order 3).
- **3. Any other value is refused with 400 and no order.** PASS. `""`, `"Phone"`, `7`, `"fax"` -> 400 `invalid_input` each. The order list still held 3 orders afterwards.
- **4. The new-order form.** PASS. `GET /orders/new` (staff) has the select `name="source"`: phone selected, email, web. Form post `source=web` -> 303 to `/orders/4`, listed with `source: web`. Form post `source=fax` -> 400 error page, `data-code="invalid_input"`, no order created. Screenshot `review-e2e-1.png` shows the sign-in page, because the browser was not signed in.
- **5. The API carries source on GET /api/orders/:id, GET /api/orders and the create answer.** FAIL. `GET /api/orders` (staff and customer) and the create answers carry `source`. `GET /api/orders/4` -> 404 `not_found`: there is no such route. Finding f-1 (high) and decision f-3.
- **6. The order page shows the source, for staff and for the customer.** PASS. `GET /orders/4` as staff and as the customer of order 4 both show `<dt>Source</dt><dd>web</dd>`.
- **7. An order that existed before migration 017 reads phone.** Checked by test, not end to end. The migration adds `NOT NULL DEFAULT 'phone'`; `test/order-source-migration.test.ts` passed. The review database was created fresh, so no pre-existing order was available on the app.

## Summary

Passed: criteria 1, 2, 3, 4 and 6 (end to end). Failed: criterion 5 (end to end). Criterion 7 is checked by its passing migration test only.
