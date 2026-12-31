# Read the warehouse of an order over the API

## Why

The driver app needs the address details of the warehouse that sends an order. Today it reads the whole warehouse list to find that one warehouse.

## What changed

Driver apps can now get the warehouse of one order in a single call, with its id, name, city and phone.

- New call `GET /api/orders/:id/warehouse`. Admin and staff accounts may read it for a placed order.
- Customer accounts get 403 `not_allowed`, also for their own orders.
- An unknown order gets the same 404 as the order call. An order not placed yet gets 404 `Warehouse not found`.
- The API document has a row for the call in the Orders table.
- No stored data changes, and the answers of the existing order calls stay the same.

## How verified

- AC1: Test "answers the warehouse of a placed order to an admin account, with exactly four keys" - passed
- AC2: Test "answers an unknown order with the same error as GET /api/orders/:id" - passed
- AC3: Test "answers a staff account the same warehouse for a placed order" - passed
- AC4: Test "refuses a customer account with 403 not_allowed, also for its own order" - passed
- AC5: Test "has an Orders row for the call that names its 404 and 403 answers" in order-warehouse-read.test.ts - passed

The full test suite and the build passed on the branch. The type check passed too. No manual checks were run.

## Risk and rollback

The call only reads data, so the risk is low. The main risk is a later edit that opens the call to customers; the customer tests catch that.

- **Not checked:** the driver app itself does not use the new call yet, and no test covers a stored warehouse id with no matching row. Neither is covered by this change.
- **To undo:** revert the commits. A plain revert is safe: no migration was added, and no stored data must be restored.

## Out of scope

The web pages, the warehouse list, the single-warehouse call, and the answers of the order calls, which get no new field.
