# End to end: issue-96 (PR 111), round 3

The app ran at http://127.0.0.1:3000 (health: database ok, invoice service ok). Requests were sent with `node .zforge/zforge.mjs review http`, using the review accounts' session cookies from the app log.

## Checks

- Health `GET /health`: pass (200, all services ok).
- AC1: `POST /api/orders` as admin with a 21-character code: pass (400 invalid_input, "Discount code is too long (at most 20 characters)").
- AC1/AC2: `POST /api/orders` as admin with a 20-character code: pass (201, `discountCode` echoed).
- AC2: `POST /api/orders` as admin with a blank code (`"   "`): pass (201, `discountCode` null).
- AC2/AC4: `POST /api/orders` as admin with no code field: pass (201, `discountCode` null).
- AC1: `POST /orders` form with a 21-character code: pass (400, "Discount code is too long (at most 20 characters)").
- AC1/AC2: `POST /orders` form with a 20-character code: pass (303 to /orders/4).
- AC2/AC4: `GET /api/orders` as admin: pass (every item carries `discountCode`: the code, or null).
- AC1: `GET /orders/new` as admin: pass (input `discountCode` with `maxlength="20"`).
- AC3: `GET /orders/1` as the customer account: pass (`<dt>Discount code</dt> <dd>REVIEW-ORDER-CODE-20</dd>`).
- AC4: `GET /orders/3` as the customer account (no code): pass (no Discount code row).
- AC5: totals of orders 1 and 3 on their pages: pass (both Net 7.50, Tax 0.00, Total 7.50). The catalogue is empty, so no line was added; the trusted test covers invoices with lines.

## Browser

- `review screenshot /orders/1` saved `review-e2e-1.png`. It shows the sign-in form, because the browser holds no session. It is not counted as evidence for any criterion.

## Not exercised

- AC4 for a real pre-change order: none exists in the review database; the trusted migration test covers it.
- AC5 with lines and an invoice: no product exists in the review catalogue; the trusted test `gives orders with and without a code the same prices, totals and invoice` covers it.
