# Show how many orders a warehouse has shipped

## Why

The planner opens every order to see how much work a warehouse has. One number from the API removes that step.

## What changed

Staff and admin accounts can now get the number of orders shipped from one warehouse with one request.

- Only shipped orders count: drafts, placed orders and cancelled orders are left out.
- A warehouse with no orders shows 0.
- Customer accounts cannot read the number.
- A new read-only API call returns the count as a single number.
- The API reference and its error table name the new call.

## How verified

- Test suite and build: the recorded run passed. It was made before the branch took in the latest main, and zforge runs both again on the final code after this run.
- Manual checks in the app: none. The screen is out of scope, so the number was checked through the tests only.

- AC1: Test "counts only the shipped orders of the warehouse, not drafts, placed or cancelled ones" in warehouse-order-count.test.ts - passed
- AC2: Test "counts only the shipped orders of the warehouse, not drafts, placed or cancelled ones" in warehouse-order-count.test.ts - passed
- AC3: Test "answers 0 for a warehouse without orders" in warehouse-order-count.test.ts - passed
- AC4: Test "answers 404 not_found for an unknown id" in warehouse-order-count.test.ts - passed
- AC5: Tests "answers a staff account with the count", "refuses a customer account with 403 not_allowed" and "answers a signed-out request with 401" in warehouse-order-count.test.ts - passed

## Risk and rollback

- The change adds a read-only call. It does not write to the database.
- The count reads every order row, because no index covers the warehouse column. An index can come later.
- The count shows no customer and no order contents.

- **Not checked:** the speed of the count on a large order table was never measured. A malformed id, such as `abc`, was not tested on the new call; it gets the same "not found" answer as the existing warehouse read.
- **To undo:** revert the commit. No stored data changed, so nothing needs restoring.

## Out of scope

- No screen or page for the number.
- No split of the number by status, date or customer.
- No change to the order list or to the stored orders.
