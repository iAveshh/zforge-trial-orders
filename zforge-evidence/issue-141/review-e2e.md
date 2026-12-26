# End to end checks

Checked on the running app with `review http`, signed in with the made-up staff and customer sessions. Setup: customers 2 (United Kingdom, EF3 4CD) and 3 (Germany, 47533) were added next to customer 1 (United Kingdom, PM1 2AB), with one draft order each.

- AC1: pass. `GET /orders/1` as staff: 200, Zone is Local. The SP prefix was not tried live; the page test covers it.
- AC2: pass. `GET /orders/2` as staff: 200, Zone is National.
- AC3: pass. `GET /orders/3` as staff: 200, Zone is Abroad.
- AC4: not counted here. Which function works out the zone cannot be seen from outside; shown by the page test and by reading the code.
- AC5: pass. `GET /orders/1` as the customer: 200, Zone is Local, the same as for staff. `GET /orders/2` as that customer: 404.
- AC6: pass. `GET /orders` as staff (3 orders) and as the customer (1 order): 200, no zone.

`review-e2e-1.png` shows only the sign-in page: the screenshot command has no session. It is not evidence for a criterion.

zforge's test run failed once and passed on the retry. The failure was in `test/order-reference.test.ts`, which this change does not touch. `test/order-page-zone.test.ts` passed both times.
