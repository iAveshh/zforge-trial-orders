# Read the warehouse of an order in one call

## Why

The driver app needs the address of the warehouse that sends an order. Today it downloads the whole warehouse list to find that one warehouse. This adds a call that returns just that warehouse.

## What changed

The driver app gets the sending warehouse of an order in one call, instead of the whole list.

- Admin and staff accounts get the warehouse of any placed order.
- Customer accounts are refused, also for their own orders.
- An unknown order gets the same not-found answer as the order itself.
- An order not placed yet has no warehouse, so the call answers not found.
- The answer holds the warehouse's id, name, city and phone, the four fields the spec lists. The API document lists the call.

## How verified

The full test command passed on the present code, and so did the build. The tests call the API directly.

- AC1: Test "answers the warehouse of a placed order to an admin account, with exactly four keys" in order-warehouse-read.test.ts - passed
- AC2: Test "answers an unknown order with the same error as GET /api/orders/:id" in order-warehouse-read.test.ts - passed
- AC3: Test "answers a staff account the same warehouse for a placed order" in order-warehouse-read.test.ts - passed
- AC4: Test "refuses a customer account with 403 not_allowed, also for its own order" in order-warehouse-read.test.ts - passed
- AC5: Test "has an Orders row for the call that names its 404 and 403 answers" in order-warehouse-read.test.ts - passed

Not verified: the driver app itself was not run against the new call. The end-to-end check and the AI review on record predate the latest change, so they are not counted here.

## Risk and rollback

- The call only reads data. It stores nothing and changes no stored data.
- A later change that lets customers use the call would expose warehouses to them. The customer test catches that.
- **Not checked:** the driver app was not run against the call. A warehouse row cannot be removed while orders point to it, because the database enforces that link.
- **To undo:** revert this change. That removes the route, the API document row and the new test file. No data needs restoring, and this change adds no migration. Keep the opening-hours migration from the other change in place.

## Out of scope

- The web pages, the order answers and the warehouse list are unchanged.
- The warehouse calls keep their opening hours. This call does not show them, as the spec lists four fields.
- A draft order gets no warehouse until it is placed.
