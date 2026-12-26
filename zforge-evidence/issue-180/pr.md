# Show the ship date on the order page

## Why

The order page shows the carrier and the tracking code of a shipment, but not the day it was shipped.

## What changed

The order page of an order with a recorded shipment now has an entry titled Shipped, before Carrier, with the UTC date of the stored ship time. Staff and the customer of the order both see it. No database, query or API change.

## How verified

The workflow ran bash scripts/test.sh and npm run build after the build; both passed. The new tests are in test/order-page-ship-date.test.ts. No manual check in a browser was done.

- AC1: test/order-page-ship-date.test.ts, "shows the UTC day of the shipment to staff" - passed
- AC2: test/order-page-ship-date.test.ts, "shows the same entry to the customer of the order" - passed
- AC3: test/order-page-ship-date.test.ts, "has no entry for a draft", "has no entry for a placed order", "has no entry for a cancelled order", "has no entry for a shipped order whose shipment is not recorded" - passed

## Risk and rollback

Low: one read-only entry on one page. The date is the UTC day, like the other dates on the page. Rollback is reverting the commit.

## Out of scope

The invoice, the order list, the CSV download, the shipping e-mail and the JSON API.
