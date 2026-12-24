# End to end review, issue-12 (PR 22)

The app ran at http://127.0.0.1:3000 (ready check passed; zforge-work/e2e/app.log shows "Order desk on http://127.0.0.1:3000").

Requests sent with `node .zforge/zforge.mjs review http`:

1. `GET /api/products?q=%00`: 400 `invalid_input`, "Search has a character that is not allowed". Pass. Supports AC4 (GET /api/products in the invalid_input row).
2. `POST /api/orders/999999/place`: 404 `not_found`, "Order not found". Pass. Supports AC5 (missing order).
3. `GET /api/orders/0/place`: 404 `not_found`. Pass. Supports AC5 (`:id` not a positive whole number; wrong method).
4. `GET /api/orders/1/place`: 404 `not_found`. Pass. Supports AC5 (wrong method).
5. `POST /api/products` with `Origin: https://evil.example`: 403 `foreign_origin`. Pass. Supports AC3 and the foreign_origin row.
6. `POST /api/orders/1/cancel` with body `not json`: 400 `invalid_input`, "The body is not valid JSON". Pass. Supports the invalid_input row (body not JSON).
7. `GET /api/products`: 200 `{"products":[]}`. Pass. The route exists and answers.
8. `GET /api/orders.csv`: 200, `text/csv`, `content-disposition: attachment; filename="orders.csv"`. Pass. Supports the internal_error row listing this call.

Criteria 1, 2, 6, 7 and 8 are checked by reading the file, the diff, the changed-files list and the trusted test result. No screenshot was taken: no criterion depends on a rendered page.

The 413 (too_large) and 502 codes were not triggered live. Their statuses were checked by reading src/http/body.ts:15 and src/invoices/service.ts:19, src/invoices/store.ts:71,148.

Result: 8 passed, 0 failed.
