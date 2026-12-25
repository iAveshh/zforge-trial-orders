# End to end review, issue-97 (PR 113)

The app ran at http://127.0.0.1:3000 (ready at /health). Requests were sent with `review http` using the admin review session from the app log. The browser had no session, so screenshots show the sign-in page; the pages were checked with `review http` instead.

## Criterion 1: the new-order form and POST /api/orders take an optional deliveryNote of at most 200 characters

- PASS: `POST /api/orders` with a deliveryNote over 200 characters returned 400 `invalid_input`, "Delivery note is too long (at most 200 characters)".
- PASS: `POST /api/orders` with a deliveryNote within the limit returned 201 and echoed `deliveryNote` (order 1).
- PASS: `GET /orders/new` contains `<input name="deliveryNote" maxlength="200">`.
- Screenshot `review-e2e-2.png` shows the sign-in page, not the form (no browser session). Not used as evidence.

## Criterion 2: the order in the API has deliveryNote (or null), and the order page shows it under "Delivery note"

- PASS: the create response for order 1 carries `deliveryNote`.
- PASS: `GET /orders/1` as admin shows `<dt>Delivery note</dt><dd>xxxx...</dd>`.
- Screenshot `review-e2e-1.png` shows the sign-in page, not the order page (no browser session). Not used as evidence.

## Criterion 3: orders created before this change have deliveryNote null

- Not exercised on the running app: it holds no order created before migration 017. Checked by test `adds a nullable delivery_note column ... leaves existing orders null` (test/delivery-note-migration.test.ts), trusted run exit 0.
