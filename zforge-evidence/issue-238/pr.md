# Read the warehouse of an order in one call

## Why

The driver app needs the address details of the warehouse that sends an order. Today it downloads the whole warehouse list to find that one warehouse.

## What changed

The driver app can read the warehouse of an order in one call, with its id, name, city, phone and opening hours.

- New call for admin and staff accounts: the warehouse an order ships from.
- An order not placed yet answers "Warehouse not found" (404). An unknown order gets the same 404 as the order itself.
- A customer gets 403, also for one of its own orders.
- The answer has five fields, not four as the spec first named. The approver settled this on the pull request: "Accept five fields", which includes opening hours.
- The API document lists the call in the Orders table. No stored data changes, and no other answer changes.

## How verified

The full test suite and the build passed, with no errors. The code was last changed before that run, so the tests ran on the present code.

- AC1: Test "answers the warehouse of a placed order to an admin account, with exactly five keys" in order-warehouse-read.test.ts - passed
- AC2: Test "answers an unknown order with the same error as GET /api/orders/:id" in order-warehouse-read.test.ts - passed
- AC3: Test "answers a staff account the same warehouse for a placed order" in order-warehouse-read.test.ts - passed
- AC4: Test "refuses a customer account with 403 not_allowed, also for its own order" in order-warehouse-read.test.ts - passed
- AC5: Test "has an Orders row for the call that names its 404 and 403 answers" in order-warehouse-read.test.ts - passed

No manual checks were made. The tests start the application themselves.

## Risk and rollback

- The call only reads data. It stores nothing, so no migration is involved.
- The customer refusal depends on the route not being open to customers. The customer test catches a change to that.
- **Not checked:** the driver app itself was not tested, only the API. The signed-in checks of the running app did not run, because sign-in failed in that run: the admin, staff and customer answers (criteria 1 to 4) are checked by the automated tests only, not in the recorded end-to-end check. The running app did answer 401 for the new call without a session.
- **To undo:** a plain revert removes the route, the document row and the test file. No data needs restoring.

## Out of scope

- The order answers, the order list, the warehouse list and the single-warehouse call stay as they are.
- The web pages do not change.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
