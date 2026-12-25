# Add a delivery note to an order

## Why

The driver needs hints for a delivery, such as where to leave the parcel. The existing order note is for the client's staff and is not shown to the driver, so there was no place for such a hint.

## What changed

- An order can carry an optional delivery note of at most 200 characters, set when the order is created.
- The new-order form has a "Delivery note" field, and `POST /api/orders` accepts `deliveryNote`. The text is trimmed before its length is checked, and an empty value is stored as no note.
- The single-order API response has `deliveryNote`, which is `null` when there is none. The order page shows it under "Delivery note" only when it is set, escaped like the other fields.
- A new migration adds a nullable `delivery_note` column with a check of at most 200 characters. Existing orders keep no note. The migration is numbered 019 because 017 is already used by the discount code migration.
- `docs/api.md` describes the field. The orders list and the CSV export are unchanged, as is the invoice.

## How verified

Commands run: `bash scripts/test.sh` (type check and all tests, including the invoice service tests) and `npm run build`. Both passed, with exit code 0, in the verify run.

- AC1: test/orders.test.ts "reading a new order", "accepts a delivery note of 200 characters and refuses one of 201" - passed
- AC1: test/orders.test.ts "order delivery note in the API and the form", "refuses a deliveryNote of 201 characters on POST /api/orders" - passed
- AC1: test/orders.test.ts "order delivery note on the pages", "has a delivery note input on the new-order form" - passed
- AC2: test/orders.test.ts "order delivery note in the API and the form", "takes deliveryNote on POST /api/orders and returns it in the order" - passed
- AC2: test/orders.test.ts "order delivery note on the pages", "shows the delivery note on the order page, escaped" - passed
- AC3: test/delivery-note-migration.test.ts "adds a nullable delivery_note column of at most 200 characters, and leaves existing orders null" - passed
- AC3: test/orders.test.ts "order delivery note in the store", "gives null when an order is created without a delivery note" - passed

Manual checks: a read of the diff for spec compliance, correctness and security (recorded in review.md and security.md). A reviewer subagent gave a non-blocking CONCERNS verdict at the pre-done checkpoint.

Not verified: no browser check of the form or the order page, and no check of the page as a customer (the spec assumes the field is visible to a customer viewing their own order). The migration name in the spec and plan says 017; that is open for the human who approves the spec.

## Risk and rollback

Low risk. The migration only adds a nullable column with a check and changes no existing rows. The new field is free text shown on the order page and escaped by the templates; the 200-character limit is enforced by the app and by the database. Rollback: drop the `delivery_note` column and revert the code change. No other data depends on it.

## Out of scope

- The invoice does not show the delivery note.
- The delivery note cannot be changed or cleared after the order is created.
- The existing `note` field and its 500-character limit are unchanged.
- The orders list API and the CSV export keep their current fields.
- Customers still create no orders.
