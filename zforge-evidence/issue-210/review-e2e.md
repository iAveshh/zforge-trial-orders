# End to end checks

All three criteria pass in the running app. The orders were made for this check: one placed order with lines of 2 and 5 pieces, and one draft without lines.

1. Pass. The downloaded file has `pieces` as its last column, and the order with 2 and 5 pieces shows `7` (`GET /api/orders.csv`, 200).
2. Pass. The order without lines shows `0` (same request).
3. Pass. The other six columns keep their order, and their values match the orders: `1,Review customer,placed,2026-12-28,2026-12-30,45.25,7`.

Also checked:

- The order list of the JSON API has no `pieces` field (`GET /api/orders`, 200).
- A customer account gets the file too (200). Only one customer had orders, so this did not test that other customers' orders stay hidden.
- Without signing in, the file is refused (401).
- 40 downloads at once all answered 200, the slowest in 140 ms.

No screenshot was taken, because no page changed.
