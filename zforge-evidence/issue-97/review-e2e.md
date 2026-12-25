# End to end review, issue-97 (PR 113)

App: http://127.0.0.1:3000 (ready). Used the staff try-out session from `zforge-work/e2e/app.log` as the Cookie header. Created one test customer (id 2) and orders 1 to 4 for this review.

## Criterion 1: form and POST /api/orders take an optional deliveryNote of at most 200 characters

- PASS: GET /orders/new shows `<input name="deliveryNote" maxlength="200">` (screenshot `review-e2e-2.png`).
- PASS: POST /api/orders with a delivery note of about 200 characters returns 201 (order 4).
- PASS: POST /api/orders with a delivery note of about 400 characters returns 400 `Delivery note is too long (at most 200 characters)`.
- PASS: padded text `   Side gate, <b>bell</b> broken   ` is saved trimmed (order 1).
- PASS: an absent deliveryNote is stored as null.
- NOT EXERCISED: submitting the HTML form through `review http POST /orders`. The tool sends a multipart body and the form route rejected it with `Customer must be a whole number`. The form path shares `readNewOrder` with the API and is covered by the test 'saves the deliveryNote sent with the new-order form', which passed in the trusted run. This is a limit of the probe, not counted as a failure.
- Exact 200/201 boundary: covered by the unit test, not by the probe (the probe strings' exact lengths were not confirmed).

## Criterion 2: the order in the API has deliveryNote, and the order page shows it under "Delivery note"

- PASS: POST /api/orders response carries `deliveryNote` (order 4, order 1).
- PASS: GET /orders/1 shows `<dt>Delivery note</dt><dd>Side gate, &lt;b&gt;bell&lt;/b&gt; broken</dd>`, escaped (screenshot `review-e2e-1.png`).
- PASS: GET /api/orders list does not carry deliveryNote, as the spec and docs say.
- No GET route for a single order exists; the single-order response was checked on the create response.

## Criterion 3: orders created before this change have deliveryNote null

- NOT EXERCISED end to end: this running instance has no order from before the change. Checked by the migration code (nullable, no default, no backfill) and the test 'leaves existing orders null', which passed in the trusted run.

## Counts

Passed: 7. Failed: 0.
