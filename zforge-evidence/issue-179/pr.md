# Show when an order was placed

## Why
The order page showed when an order was created, but not when it was placed.

## What changed
The page of a placed or shipped order now shows a Placed entry, with the UTC date, directly after Created. Draft and cancelled orders have no such entry, including orders cancelled after they were placed. Staff and the order's customer see the same entry. An order with no stored placing time shows no entry. The change is to the order page only, with new page tests.

## How verified
The test script and the build passed in the recorded run. The security review of the diff found nothing to fix. Not verified: no manual look at the page in a browser, and no test for a placed or shipped order without a stored placing time.

- AC1: test/order-page-placed.test.ts, "shows Placed after Created on a placed order" - passed
- AC2: test/order-page-placed.test.ts, "shows Placed after Created on a shipped order" - passed
- AC3: test/order-page-placed.test.ts, "has no Placed entry on a draft" - passed
- AC4: test/order-page-placed.test.ts, "has no Placed entry on an order cancelled as a draft" and "has no Placed entry on an order cancelled after it was placed" - passed
- AC5: test/order-page-placed.test.ts, "shows a customer the same Placed entry as staff on its own placed order" - passed

## Risk and rollback
Low risk: a display-only change to one page, with no schema, data, API or permission change. Revert the commit to roll back.

## Out of scope
The order list, the CSV download, API responses, e-mails and invoices.
