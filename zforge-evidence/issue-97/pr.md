# Add a delivery note to an order

## Why

The driver needs hints for the delivery, such as where to leave the parcel. The existing order note is for staff and is not for the driver, so an order had nowhere to hold such a hint.

## What changed

Planned: an optional `deliveryNote` of at most 200 characters on new orders, set through the new-order form and `POST /api/orders`. A nullable column is added by migration `017_delivery_note.sql`; existing orders have `null`. The order page shows the note under "Delivery note" when there is one.

## How verified

Not built yet. The plan is to run the test suite (`bash scripts/test.sh`) with API tests for the create path with and without the note, the 200-character limit, the `null` value for older orders, and the page label. zforge-verify rewrites this section with the results.

## Risk and rollback

Additive nullable column with a check; no existing data changes. Rollback: drop `delivery_note` and revert the code change.

## Out of scope

The invoice, the orders CSV export, editing the delivery note after an order is created, and the existing staff `note` field.
