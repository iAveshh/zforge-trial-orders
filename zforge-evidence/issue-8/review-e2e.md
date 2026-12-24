# End to end review: issue-8 (PR 17)

App checked at http://127.0.0.1:3000 (the `aiReview.e2e.ready` address). Channels used: `api` and `browser`.

Setup (not counted): created product 1 (P-AI-1), customer 1 and order 1 through `POST /api/products`, `POST /api/customers` and `POST /api/orders`. The app's database now holds this probe data.

## Criterion 1: quantity 0 through the API is refused, nothing saved

- PASS: `POST /api/orders/1/lines` with quantity 0 returned 400 `invalid_input`, message "Quantity must be at least 1".
- PASS: `GET /orders/1` afterwards showed no quantity-0 line.

## Criterion 2: quantity -5 through the API is refused, nothing saved

- PASS: `POST /api/orders/1/lines` with quantity -5 returned 400 `invalid_input`.
- PASS: `GET /orders/1` showed no -5 line.

## Criterion 3: quantity 0 or -5 through the form is refused with the reason

- PASS: `POST /orders/1/lines` (urlencoded, quantity -5) returned 400 with an HTML page "That did not work", stating "Quantity must be at least 1".
- PASS: the same for quantity 0.

Note: the CLI's multipart `--form` body was not read as form fields by the app ("Product must be a whole number" for a valid product). The form checks therefore used a urlencoded body in `zforge-work/review/data/request.json`, with the `application/x-www-form-urlencoded` header. This is a limit of the test tool, not a defect in the change.

## Criterion 4: quantity 1 through the API adds the line

- PASS: `POST /api/orders/1/lines` with quantity 1 returned 201 with one line, productId 1, quantity 1.

## Criterion 5: quantity 1 through the form redirects to the order page

- PASS: `POST /orders/1/lines` (urlencoded, quantity 1) returned 303 with location `/orders/1`.
- PASS: `review-e2e-1.png` (screenshot of `/orders/1`) shows the saved line.

## Criterion 6: other refusals unchanged

- PASS: quantity 100001 returned 400 "Quantity is too large (at most 100000)".
- PASS: quantity 1.5 returned 400 "Quantity must be a whole number".
- PASS: quantity "2" (text) returned 400 "Quantity must be a whole number".
- PASS: a missing quantity returned 400 "Quantity must be a whole number".

## Observation (not a finding)

`GET /orders/1` shows exactly two lines, both quantity 1 (one from the API, one from the form). No refused line was saved. The "Add a line" quantity input has no `min="1"` (src/orders/pages.ts, not in this change); the server still refuses 0 and -5, so this is only a UX gap.

Total: 12 checks passed, 0 failed.
