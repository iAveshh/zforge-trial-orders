# End to end: issue-9 (PR 19)

App: http://127.0.0.1:3000 (started by zforge; `aiReview.e2e.use`: api, browser). Test data was created in the running app for these checks: customer 1 (Harbour Hardware), product 1 (BOLT-M6), orders 1 (draft, then placed and cancelled) and 2 (placed, invoiced INV-2026-00001, shipped). The database was empty when the checks started (GET /api/orders returned an empty list).

Checks, by acceptance criterion:

- AC1, pass: GET /orders/2 (invoiced) shows `<a href="/invoices/1">Invoice INV-2026-00001</a>`. Screenshot `review-e2e-1.png` shows "Invoice INV-2026-00001".
- AC2, pass: the same link points to `/invoices/1`, the invoice id of order 2.
- AC3, pass: GET /orders/1 (draft, no invoice) has no invoice link or invoice number. Screenshot `review-e2e-2.png` shows the actions and the add-line form as before.
- AC4, pass: `invoiceNumber` is present in the order JSON of every call listed:
  - POST /api/orders: `null` (order 1 created, no invoice);
  - POST /api/orders/1/lines: `null`;
  - POST /api/orders/1/place: `null`;
  - POST /api/orders/1/cancel: `null` (order 1 cancelled, no invoice);
  - POST /api/orders/2/ship: `"INV-2026-00001"` with `invoiceId: 1`.
  - POST /api/orders/2/cancel (invoiced, shipped): refused with 409 `wrong_status`, as before.
- AC5, pass: GET /orders screenshot `review-e2e-3.png` shows the same columns (Order, Customer, Status, Created, Delivery) and no invoice number.
- AC6: not an app check. It rests on zforge's trusted record (`zforge-evidence/issue-9/test-result.json`, exit code 0), not on a request.

Counts: 10 checks passed, 0 failed (the 409 check is counted as a check; it is not an acceptance criterion).

Evidence files: `review-e2e-1.png`, `review-e2e-2.png`, `review-e2e-3.png` (in `zforge-work/e2e/`).
