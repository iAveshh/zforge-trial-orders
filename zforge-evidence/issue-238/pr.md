# Show the warehouse of an order over the API

## Why

The driver app needs the address of the warehouse that sends an order. Today it reads the whole warehouse list to find that one warehouse. A single call now gives it.

## What changed

The driver app can read the warehouse of one order in one call.

- A new call returns the warehouse of a placed order: its id, name, city and phone.
- Admin and staff accounts may read it. A customer account is refused.
- An unknown order gets the same not-found answer as the order itself. A draft order has no warehouse yet, so it gets not found too.
- The API document lists the call in its Orders table, with who may read it.
- Merging this pull request also ships a warehouse city filter from an earlier change on this branch. It is not on the default branch yet, and a person decides whether it belongs here.

## How verified

The full test suite and the build pass on the present code. The tests of the city filter are in `test/warehouses-city.test.ts`, and they pass too.

- AC1: Test "answers the warehouse of a placed order to an admin account, with exactly four keys" - passed
- AC2: Test "answers an unknown order with the same error as GET /api/orders/:id" - passed
- AC3: Test "answers a staff account the same warehouse for a placed order" (a draft answers 404 as decided) - passed
- AC4: Test "refuses a customer account with 403 not_allowed, also for its own order" - passed
- AC5: Test "has an Orders row for the call that names its 404 and 403 answers" - passed

## Risk and rollback

- The call only reads data. It stores nothing, so no data changes and no migration is needed.
- The customer refusal depends on the route not being open to customers. A later change that opens it would let a customer read the warehouse of any order, including other customers' orders. The customer test catches that.
- **Not checked:** the call is not tried in the running application with a real driver account. The tests cover it through the same app code.
- **To undo:** revert the change. It removes the route, the document row and the new test file. No stored data needs restoring. The city filter from the earlier change is undone separately.

## Out of scope

- No change to the order answers, the warehouse list's default answer, the single-warehouse call or the web pages.
