# Show when an order was placed

## Why
The order page shows when an order was created, but not when it was placed.

## What changed
Planned: the page of a placed or shipped order shows a Placed date after the Created date. Draft and cancelled orders do not show it.

## How verified
Not built yet. The plan is to add page tests for placed, shipped, draft and cancelled orders and the customer view, and to run the test script and the build.

## Risk and rollback
Display-only change to the order page, with no schema or data change. Revert the commit to roll back.

## Out of scope
The order list, the CSV download, the API, e-mails and invoices.
