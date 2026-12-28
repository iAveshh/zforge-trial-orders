# End to end check

Signed in as the made-up staff account. One order was placed with two lines (2 and 5 pieces). A second order was left without lines. Then the orders file was downloaded with `GET /api/orders.csv` (200):

```
order,customer,status,created,delivery,total,pieces
2,Review customer,draft,2026-12-28,,0.00,0
1,Review customer,placed,2026-12-28,2026-12-30,49.50,7
```

1. Pass. `pieces` is the last column, and the order with 2 and 5 pieces shows `7`.
2. Pass. The order without lines shows `0`.
3. Pass. The other six columns are in the same order. The total 49.50 is goods 35.00, shipping 7.50 and tax 7.00.

Also checked: `GET /api/orders` (200) has no `pieces` field, so the JSON list is unchanged.

Load: 40 downloads at once all answered 200, the slowest in 123 ms. The database held only two orders.

No screenshot was taken, because no page changed.
