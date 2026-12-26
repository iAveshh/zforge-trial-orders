# Get one order by its id

## Why

A tool that needs one order has to load the whole list, and the list answers have no lines.

## What changed

A new call, `GET /api/orders/:id`, returns one order with its lines, shipment and invoice id, in the same shape as the other order calls. Admin and staff read any order. A customer account reads its own orders only; another customer's order gets the same not-found answer as an unknown id. The API document describes the call, adds it to the customer access rule and names it in the error rows. The typed lists of customer routes in the tests include it.

## How verified

The test script (type check and all tests) and the build passed, run again after the default branch was merged in. The diff was reviewed against the spec and checked for clashes with the merged barcode and payment logging changes, and a security review of it was done. No manual call against a running app was made in this verification, and no test covers a malformed id for this call in particular.

- AC1: test/orders-read.test.ts, "answers a draft with its lines, and no shipment or invoice" and "answers a shipped order as the ship call did, then with the id of its invoice" - passed
- AC2: test/orders-read.test.ts, "answers an unknown id 404 not_found" - passed
- AC3: test/orders-read.test.ts, "answers a customer its own order, and another customer’s order as an unknown one" - passed
- AC4: test/orders-read.test.ts, "answers 401 sign_in_required without a session" - passed
- AC5: test/docs.test.ts, "describes the call, allows it to a customer and names it in the error rows" - passed

## Risk and rollback

The call adds a route that customer accounts may use, so the ownership check matters. A customer now sees in JSON some line fields of its own orders that the order page does not show, including the agreed and normal price on orders not yet invoiced. No data change and no migration. Rollback is reverting the pull request.

## Out of scope

Changing an order, and any change to the list answers, the CSV, the web pages or the shape of an order answer.
