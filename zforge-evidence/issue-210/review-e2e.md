# End to end checks

All three acceptance criteria pass on the running app. The checks used `GET /api/orders.csv`, signed in as admin.

Test data: order 1 has two lines (2 and 5 pieces) and was placed. Order 2 is a draft without lines.

1. **Pass.** The new last column is `pieces`. Order 1 shows `7`: `1,Review customer,placed,2026-12-28,2026-12-30,45.25,7`.
2. **Pass.** Order 2 has no lines and shows `0`: `2,Review customer,draft,2026-12-28,,0.00,0`.
3. **Pass.** The other six columns keep their order. The total of 45.25 is right: goods 32.50, shipping 7.50, tax 5.25.

Also checked:

- The customer account of these orders gets the same file.
- Without a sign-in the download is refused with 401.
- `GET /api/orders` has no `pieces` field, so the JSON answer did not change.
- 40 downloads at once all answered 200, the slowest in 112 ms.

No screenshot was taken, because no page changed.

Not tried: a second customer's orders, and an export with many orders.
