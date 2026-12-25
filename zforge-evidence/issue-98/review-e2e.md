# End to end: issue-98 (order source)

App: http://127.0.0.1:3000 (ready, /health). Used: api and browser. Sessions: staff (review-staff), customer (review-customer, customer 1) from zforge-work/e2e/app.log. The screenshot command sends no session, so its images show the sign-in page; they are not evidence.

## Criterion 1: API creates the order with the source it names
- PASS: POST /api/orders source "email" (staff) -> 201, "source":"email" (order 1).
- phone and web: test 'keeps the source %s that the API call names' (test/orders.test.ts), passed.

## Criterion 2: no source, or null, gives phone
- PASS: POST without source -> 201, "source":"phone" (order 2).
- PASS: POST with source null -> 201, "source":"phone" (order 3).

## Criterion 3: other values refused with 400, no order
- PASS: source "" -> 400 invalid_input; source 1 -> 400 invalid_input.
- PASS (earlier round): "Phone" and "fax" -> 400 invalid_input.
- PASS: GET /api/orders afterwards lists exactly orders 1 to 3.

## Criterion 4: form select, and refusal on post
- PASS: GET /orders/new (staff) HTML has select name="source" with phone (selected), email and web.
- PASS: POST /orders source=web -> 303 /orders/4; the order shows source web.
- PASS: POST /orders source=fax -> 400 invalid_input, "Source must be one of phone, email, web"; no order created.
- Note: the multipart form (--form) was refused for customerId, so the form was sent URL-encoded. This is a limit of the review tool, not of the app.

## Criterion 5: API answers carry source
- PASS: POST /api/orders answers (201) carry source.
- PASS: GET /api/orders (staff) and GET /api/orders (customer) carry source on each order.
- PASS by test: POST /api/orders/:id/lines answer. No products exist in the review database, so it was not sent live; test 'carries the source on the answer of the add-line call and in the list' passed.
- Not built, by decision (f-3, Option B): GET /api/orders/4 -> 404 not_found. Criterion 5 is checked on the existing routes.

## Criterion 6: order page shows the source to staff and to the customer
- PASS: GET /orders/4 as staff -> <dt>Source</dt><dd>web</dd>.
- PASS: GET /orders/4 as the customer who owns it -> <dt>Source</dt><dd>web</dd>.
- Screenshot review-e2e-2.png shows the sign-in page (no session sent); not evidence.

## Criterion 7: an order from before migration 017 reads phone
- PASS by test: 'gives an existing order the source phone, and refuses any other spelling' (test/order-source-migration.test.ts), passed. Not checked on the review app, whose database was created fresh.

Screenshot review-e2e-1.png (the new-order form) also shows the sign-in page; the form was checked through its HTML instead.
