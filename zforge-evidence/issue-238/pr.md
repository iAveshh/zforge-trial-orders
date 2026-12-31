# Read the warehouse of an order over the API (issue-238)

## Why

The driver app needs the address details of the warehouse that sends an order. Today it reads the whole warehouse list to find that one warehouse.

## What changed

Planned: one new call, `GET /api/orders/:id/warehouse`, for admin and staff accounts. It answers the id, name, city and phone of the warehouse the order ships from. Customers get 403. An unknown order gets the same not-found answer as the order itself. The API document gets a row for the call. No stored data changes.

## How verified

Not built yet. The plan is to test each acceptance criterion of the spec in a new test file, and to run the project's test command.

## Risk and rollback

The call only reads data, and no migration is involved. A plain revert of the commit is safe: it removes the route, the document row and the new test file.

## Out of scope

The web pages, the warehouse list, and the answers of the order calls, which get no new field.
