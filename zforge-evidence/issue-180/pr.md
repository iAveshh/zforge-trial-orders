# Show the ship date on the order page

## Why

The order page shows the carrier and the tracking code of a shipment, but not the day it was shipped.

## What changed

Planned: the order page of an order with a shipment gets an entry titled Shipped with the UTC date of the stored ship time, in the staff view and the customer view. No database, query or API change.

## How verified

Not built yet. Plan: tests for the staff view, the customer view and an order without a shipment, run with bash scripts/test.sh, then npm run build.

## Risk and rollback

Low: one read-only entry on one page. The date is the UTC day, like the other dates on the page. Rollback is reverting the commit.

## Out of scope

The invoice, the order list, the CSV download, the shipping e-mail and the JSON API.
