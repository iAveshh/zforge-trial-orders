# Read the warehouse of an order in one call

## Why

The driver app needs the address details of the warehouse that sends an order. Today it downloads the whole warehouse list to find that one warehouse.

## What changed

The driver app can read the warehouse of an order in one call, with its id, name, city, phone and opening hours.

- New call for admin and staff accounts: the warehouse an order ships from.
- An order not placed yet answers "Warehouse not found" (404); an unknown order gets the same 404 as the order itself.
- A customer gets 403, also for one of its own orders.
- Deviation from the approved spec: the spec named four fields. The answer has five, because an earlier change made opening hours part of every warehouse answer. The approver should confirm this.
- The API document lists the call in the Orders table. No stored data changes, and no other answer changes.

## How verified

The full test suite and the build ran on the final code; both passed with no errors.

- AC1: Test "answers the warehouse of a placed order to an admin account, with exactly five keys" in order-warehouse-read.test.ts - passed
- AC2: Test "answers an unknown order with the same error as GET /api/orders/:id" in order-warehouse-read.test.ts - passed
- AC3: Test "answers a staff account the same warehouse for a placed order" in order-warehouse-read.test.ts - passed
- AC4: Test "refuses a customer account with 403 not_allowed, also for its own order" in order-warehouse-read.test.ts - passed
- AC5: Test "has an Orders row for the call that names its 404 and 403 answers" in order-warehouse-read.test.ts - passed

No manual checks were made. The tests start the application themselves.

## Risk and rollback

- The call only reads data. It stores nothing, so no migration is involved.
- The customer refusal depends on the route not being open to customers. The customer test catches a change to that.
- **Not checked:** the driver app itself was not tested, only the API. The automated review could not send a signed-in customer request, so the customer refusal rests on the automated test. The automated review's approval also predates the last fix to the code.
- **To undo:** a plain revert removes the route, the document row and the test file. No data needs restoring.

## Out of scope

- The order answers, the order list, the warehouse list and the single-warehouse call stay as they are.
- The web pages do not change.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
