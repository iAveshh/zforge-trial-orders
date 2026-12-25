# End to end review, issue-97 (PR 113)

The app ran at http://127.0.0.1:3000 (`aiReview.e2e.ready`). Requests were sent with `node .zforge/zforge.mjs review http`, using the review cookies from the app log. Screenshots were not taken: the browser command has no session, so its pages would show the sign-in page.

## Criterion 1: the form and POST /api/orders take an optional deliveryNote of at most 200 characters

- pass: POST /api/orders with `deliveryNote` "Ring at the back door, leave by the bins" returns 201 and the value (order 1).
- pass: POST /api/orders with an over-long `deliveryNote` returns 400 `invalid_input`, "Delivery note is too long (at most 200 characters)".
- pass: GET /orders/new contains `<input name="deliveryNote" maxlength="200" />`.
- Not sent end to end: the exact 200/201 boundary. Covered by test/orders.test.ts "accepts a delivery note of 200 characters and refuses one of 201" (passed).

## Criterion 2: the API has deliveryNote (or null); the order page shows it under "Delivery note"

- pass: the POST /api/orders response has `deliveryNote`.
- pass: GET /orders/1 as admin shows `<dt>Delivery note</dt><dd>Ring at the back door, leave by the bins</dd>`.
- pass: GET /orders/1 as the review customer shows the same entry (matches decision d-1).

## Criterion 3: orders created before the change have deliveryNote null

- Not exercised on the running app: it has no order from before the change. Checked by test/delivery-note-migration.test.ts (passed in the trusted run) and by the migration, which adds a nullable column with no backfill.

Evidence files: none (no screenshots).
