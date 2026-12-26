# End to end checks

Checked with `review http` on the running app, with the try-out staff and customer sessions. Test data: three made-up customers were added, and one draft order for each of the four customers. No screenshots were taken; the evidence is the HTML of the answers.

1. **Pass.** `GET /orders/1` (United Kingdom, PM1 2AB) and `GET /orders/4` (United Kingdom, SP2 1AA) as staff: 200, Zone is Local.
2. **Pass.** `GET /orders/2` (United Kingdom, EF3 4CD) as staff: 200, Zone is National.
3. **Pass.** `GET /orders/3` (Germany, 47533) as staff: 200, Zone is Abroad.
4. **Pass.** The pages show what the helper gives for each address. Read in the code: the route calls `shippingZone`, and the rule is not repeated elsewhere in `src`.
5. **Pass.** `GET /orders/1` as the customer: 200, Zone is Local, the same as for staff.
6. **Pass.** `GET /orders` as staff and as the customer: 200, no zone on the list.

Also checked: `GET /orders/2` as a customer who does not own that order still answers 404.
