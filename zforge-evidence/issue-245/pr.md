# Count the orders of a warehouse over the API (issue-245, #245)

## Why

The planner opens every order to see how much work a warehouse has. A single number from the API saves that work.

## What changed

Planned: a read-only route `GET /api/warehouses/:id/order-count` that answers the number of shipped orders of one warehouse. Staff and admin accounts may read it; customer accounts may not. No stored data changes.

## How verified

Not built yet. The plan is to test each acceptance criterion in a new test file, and to run the full test suite.

## Risk and rollback

No stored data changes and no migration. A plain revert of the commit is a safe rollback.

## Out of scope

No page for the number, no split by status, date or customer, and no change to the order list.
