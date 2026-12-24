# End to end: issue-28 (returns API)

The app at http://127.0.0.1:3000 was running (the start check passed). I created a test customer, product (stock 10, price 333, tax 20%) and order, placed it, shipped 3 pieces, then sent the requests below. The database held no other data.

## Criterion by criterion

- AC1 (POST records a return, 201 with the fields): pass. Unopened return of 2 pieces gave 201 with id 1, orderId 1, state unopened, lines, refundCents 799.
- AC2 (refund is price plus tax, no shipping): pass. 2 pieces gave 799 (666 + 133); a later damaged piece gave 400, which is 1199 - 799.
- AC3 (forbidden return refused with 409, nothing saved): pass. A return of the placed, unshipped order gave 409 return_not_allowed. Returning 2 more pieces after 2 of 3 were already returned gave 409 with the pieces message. Stock and returns were unchanged. The other refusal rules were checked by reading `src/returns/rules.ts` and by the passing tests, not live.
- AC4 (bad body gives 400 invalid_input): pass. State `refund` gave 400 "State must be unopened or damaged"; lineId 1.5 gave 400 "Line must be a whole number".
- AC5 (unknown order gives 404 not_found for POST and GET): pass. Both answered 404 "Order not found".
- AC6 (unopened raises stock): pass. Stock was 7 after shipping, and 9 after the unopened return of 2.
- AC7 (damaged leaves stock unchanged): pass. Stock stayed at 9 after the damaged return of 1.
- AC8 (simultaneous returns cannot over-return): not run live. Checked by reading the lock in `src/returns/store.ts` and by the passing concurrency test.
- AC9 (GET lists returns oldest first, refunds equal the POST answers): pass. GET answered 200 with two returns, ids 1 and 2, refunds 799 and 400, equal to the POST answers.
- AC10 (docs): not run live. Checked by reading `docs/api.md`.
- AC11 (tests cover AC1 to AC9 and the test script passes): not run live. `zforge-evidence/issue-28/test-result.json` shows exit 0.

## Evidence files

- `review-e2e-1.png`: the order #1 page of the shipped test order, which renders with its lines, carrier and tracking code.
