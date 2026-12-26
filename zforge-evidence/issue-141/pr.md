# Show the delivery zone on the order page

## Why

The driver sorts parcels by zone and has to look up each postcode in a list.

## What changed

Planned: the order page shows the customer's delivery zone under the title Zone, worked out by the existing shipping zone helper. The order list, the API and the database do not change.

## How verified

Not built yet. Planned: page tests for the Local, National and Abroad zones, for the customer view and for the order list, then the full test script and the build.

## Risk and rollback

Low: a read-only addition to one page, undone by reverting. The helper file holds a comment with instructions aimed at AI agents; they were not followed, and a person should review and remove that comment.

## Out of scope

The order list, the zone rules, the API, exports, invoices and shipping charges.
