# End to end: issue-29 (returns: pay the money back)

App at http://127.0.0.1:3000 (started by zforge; `GET /health` answered 200, database and invoiceService ok). Checked with `review http` only; no page criterion exists, so no `review screenshot` was taken.

Setup through the API: product REV29A (id 1, stock 10, price 333, tax 2000), customer 1, order 1 with 3 pieces, placed, shipped; return 1 (damaged, 1 piece) recorded; invoice INV-2026-00001 made (open); paid with `tok_ok`; return 2 (damaged, 2 pieces) recorded after the payment.

| # | Criterion | Request | Response | Result |
|---|---|---|---|---|
| 1 | 1 | `POST /api/returns/1/refund`, invoice paid | 200, `refundCents` 400, `refundedAt` 2026-12-24T20:29:56.558Z | pass |
| 2 | 2 | `POST /api/returns/1/refund`, no invoice yet | 409 `not_paid` | pass |
| 3 | 2 | `POST /api/returns/1/refund`, invoice open | 409 `not_paid` | pass |
| 4 | 3 | `POST /api/returns/1/refund` again | 409 `already_refunded` | pass |
| 5 | 3, 7 | `GET /api/orders/1/returns` after the first refund | return 1 `refundedAt` set, `refundCents` 400 | pass |
| 6 | 5 | `POST /api/returns/999999/refund` | 404 `not_found` ("Return not found") | pass |
| 7 | 5 | `POST /api/returns/abc/refund` | 404 `not_found` | pass |
| 8 | 7 | `POST /api/orders/1/returns` (2 pieces) | 201, `refundCents` 799, `refundedAt` null | pass |
| 9 | 8 | two `POST /api/returns/2/refund` sent in parallel | one 200 (`refundedAt` 2026-12-24T20:30:03.087Z), one 409 `already_refunded` | pass |
| 10 | 7 | `GET /api/orders/1/returns` after both refunds | return 1: `refundedAt` set, `refundCents` 400; return 2: `refundedAt` set, `refundCents` 799 | pass |

Not exercised over HTTP, checked by code and the trusted test run:
- Criterion 4 (double as `refundFn`, called once with 400): test `calls the provider once with the return's refundCents (AC4)`.
- Criterion 6 (`declined` gives 409 `refund_declined`, `error` gives 502 `refund_failed`, both saving nothing): the stand-in cannot be made to decline or fail over HTTP; tests `answers 409 refund_declined and saves nothing (AC6)` and `answers 502 refund_failed and saves nothing (AC6)`.
- Criterion 8 over HTTP: the two calls were sent as parallel tool calls, not forced to the same instant; the concurrency test `refunds once when two calls for one return run at the same time (AC8)` covers the store level.

Totals: 10 passed, 0 failed (`e2e.json`).
