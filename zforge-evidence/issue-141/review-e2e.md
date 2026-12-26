# End to end checks

The app ran at http://127.0.0.1:3000. The review created three customers and four draft orders through the API with the try-out staff session, then read the pages over HTTP. No screenshot was taken.

1. **Pass.** `GET /orders/1` (United Kingdom, PM1 2AB) and `GET /orders/2` (UK, sp2 1aa) as staff: 200, Zone is Local.
2. **Pass.** `GET /orders/3` (United Kingdom, EF3 4CD) as staff: 200, Zone is National.
3. **Pass.** `GET /orders/4` (Germany, 47533) as staff: 200, Zone is Abroad.
4. **Not counted here.** Shown by the page test and by reading the code: the route calls `shippingZone`, and no other file in `src` holds the rules.
5. **Pass.** `GET /orders/1` with the customer's own session: 200, Zone is Local, the same as for staff. Another customer's order (`GET /orders/3`) answers 404 to that session.
6. **Pass.** `GET /orders` as staff (4 orders) and as the customer (1 order): 200, no zone on the list.

No burst was sent: the change only adds one read by primary key to a page that only reads.
