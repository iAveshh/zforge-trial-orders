# End to end checks: issue-29 (PR 66)

The app at http://127.0.0.1:3000 answered `GET /health` with 200 and was used through `node .zforge/zforge.mjs review http` only. No screenshots were taken: the change is an API change and the acceptance criteria are all checked over HTTP.

Setup through the API: customer 1, product 1 (price 333, tax 20%, stock 10), order 1 with 3 pieces shipped, return 1 of 1 piece (refundCents 400), order 2 with 1 piece shipped, return 2 of 1 piece on order 2 (refundCents 400).

| # | Criterion | Check | Result |
|---|---|---|---|
| 1 | 1 | `POST /api/returns/1/refund` with the invoice of order 1 paid | pass: 200, refundCents 400, refundedAt set |
| 2 | 2 | `POST /api/returns/1/refund` with no invoice on order 1 | pass: 409 not_paid |
| 3 | 2 | `POST /api/returns/1/refund` with an open invoice | pass: 409 not_paid |
| 4 | 2 | `POST /api/returns/2/refund` with no invoice on order 2 | pass: 409 not_paid |
| 5 | 3 | second `POST /api/returns/1/refund` | pass: 409 already_refunded |
| 6 | 5 | `POST /api/returns/999999/refund` | pass: 404 not_found |
| 7 | 5 | `POST /api/returns/abc/refund` | pass: 404 not_found |
| 8 | 7 | `GET /api/orders/1/returns` after the refund | pass: refundedAt set, refundCents 400 |
| 9 | 7 | `GET /api/orders/2/returns` after the refund | pass: refundedAt set, refundCents 400 |
| 10 | 8 | two `POST /api/returns/2/refund` calls sent one after the other | pass: 200, then 409 already_refunded |

Not exercised over HTTP: criteria 4 and 6 (the stand-in always succeeds, so `declined` and `error` cannot be reached through the API). They rest on the store tests in `test/returns-refund.test.ts`, which passed in the trusted run. Criterion 8 was also checked at store level by a test that runs the two calls at the same time; the HTTP calls were sent one after the other.

Totals: 10 passed, 0 failed.
