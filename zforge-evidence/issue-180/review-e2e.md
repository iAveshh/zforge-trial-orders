# End to end

Checked with `review http` against the running app, using the try-out sessions from its log. Setup through the API: one product and three orders for customer 1. Order 1 was placed and shipped, order 2 placed, order 3 left as a draft and then cancelled.

- AC1: pass. `GET /orders/1` as staff: 200, `Shipped` / `2026-12-26`, before Carrier. The stored ship time is `2026-12-26T13:16:27.406Z`.
- AC2: pass. `GET /orders/1` as the customer of the order: 200, the same entry in the customer view.
- AC3: pass. `GET /orders/2` (placed) and `GET /orders/3` (draft, then cancelled): 200, no entry titled `Shipped`.

Limits of the live check:

- Orders were created and shipped on the same day, so the live pages alone cannot tell the ship date from the creation date. The new tests set a distinct ship time near midnight UTC, and they passed in zforge's run.
- A shipped order with no recorded shipment cannot be made through the app. A passing test covers it.
- No screenshots were taken; the HTML was read directly.
