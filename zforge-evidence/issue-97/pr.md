# Add a delivery note to an order

## Why

The driver needs hints for the delivery, such as where to leave the parcel. The existing order note is for the client's staff and is not shown to the driver, so an order had nowhere to hold such a hint.

## What changed

- New orders take an optional `deliveryNote` of at most 200 characters, set through the new-order form and `POST /api/orders`. Blank or padded text is trimmed, and an empty value is stored as no note.
- The single-order API response carries `deliveryNote` (`null` when there is none). The order page shows it under "Delivery note" when there is one, and the text is escaped.
- Migration `017_delivery_note.sql` adds a nullable `delivery_note` column with a 200-character check. Existing orders have no delivery note.
- The list API, the orders CSV export and the invoice are unchanged.

## How verified

- Test suite: `bash scripts/test.sh` (type check, the unit and API tests, and the invoice service tests) passed with no failures.
- Build: `npm run build` passed.
- Manual checks: none beyond the tests.
- Not verified: the order form and page were checked through the test HTTP client, not in a browser. The invoice service was exercised through the test stubs, not a live service.

- AC1: `test/orders.test.ts` "reading a new order" and "order delivery note in the API and the form" - passed
- AC2: `test/orders.test.ts` "order delivery note on the pages" and "order delivery note in the store" - passed
- AC3: `test/delivery-note-migration.test.ts` "migration 017 delivery_note" - passed

## Risk and rollback

The migration only adds a nullable column with a check, so no existing row changes. The text is shown on the order page, so it is escaped there and limited to 200 characters at input and in the database. Rollback: drop the `delivery_note` column and revert the code change; no other data depends on it.

## Out of scope

- The invoice does not show the delivery note.
- Changing or clearing the delivery note after an order is created.
- The existing staff `note` field, which keeps its 500-character limit.
- The orders list API and the orders CSV export, which keep their current fields.
- Customer-side order creation.
