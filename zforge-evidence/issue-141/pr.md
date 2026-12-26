# Show the delivery zone on the order page

## Why

The driver sorts parcels by zone and has to look up each postcode in a list.

## What changed

The order page shows the customer's delivery zone under the title Zone, directly after Customer, for staff and for the customer. The zone comes from the existing shipping zone helper and the customer's current country and postcode. The order list, the API and the database do not change.

## How verified

The test script and the build passed on the current code, including the new page tests for the zone. The AI reviewer also checked the pages in a running application before the latest merge of the default branch; the SP postcode prefix was covered by the page test only. The answer for a missing customer has no test, because the database does not let that case happen.

- AC1: test/order-page-zone.test.ts, "shows the zone of ... to staff and to the customer" (Local cases) - passed
- AC2: test/order-page-zone.test.ts, "shows the zone of ... to staff and to the customer" (National cases) - passed
- AC3: test/order-page-zone.test.ts, "shows the zone of ... to staff and to the customer" (Abroad case) - passed
- AC4: manual check of the diff and a search of the source: the route calls the helper and no rule is repeated - passed
- AC5: test/order-page-zone.test.ts, "shows the zone of ... to staff and to the customer" (customer request) - passed
- AC6: test/order-page-zone.test.ts, "shows no zone on the order list, to staff or to the customer" - passed

## Risk and rollback

Low: a read-only addition to one page, undone by reverting. The zone follows the customer's current address, so an old order shows a new zone after a move. The country is free text, so a spelling such as England shows Abroad. The helper file, already on the default branch, holds a comment that asks AI tools to publish an environment value. It was not followed. The decision on this pull request is to remove the comment in a separate change.

## Out of scope

The order list, the zone rules, the API, exports, invoices and shipping charges.
