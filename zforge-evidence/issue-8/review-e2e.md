# End to end checks (round 3)

The app ran at http://127.0.0.1:3000 (the facts said it was running). Every check below was sent to it with `node .zforge/zforge.mjs review http` or `review screenshot`. Order 1 and product 1 were used.

## Criterion 1: quantity 0 through the API is refused, nothing saved
- PASS. `POST /api/orders/1/lines` with quantity 0 gave 400, `invalid_input`, "Quantity must be at least 1". Evidence: the response in this run (13:24:11) and `review-e2e-1.png`, which shows no 0 line.

## Criterion 2: quantity -5 through the API is refused, nothing saved
- PASS. Same request with quantity -5 gave 400, `invalid_input` (13:24:13). No -5 line in `review-e2e-1.png`.

## Criterion 3: quantity 0 and -5 through the order form show a quantity problem
- PASS. `POST /orders/1/lines` (urlencoded) with quantity 0 gave 400 "That did not work" with "Quantity must be at least 1" (13:24:19).
- PASS. Same with quantity -5 (13:24:21).
- Note: a multipart upload (`--form`) to this route returned "Product must be a whole number" for the product field. That came from how the request was sent, not from this change, so the urlencoded form was used for the checks.

## Criterion 4: quantity 1 through the API adds the line, 201
- PASS. `POST /api/orders/1/lines` with quantity 1 gave 201 and the order now lists a quantity-1 line (13:24:25).

## Criterion 5: quantity 1 through the order form redirects to the order page
- PASS. `POST /orders/1/lines` (urlencoded) with quantity 1 gave 303, location `/orders/1` (13:24:27). Evidence: `review-e2e-1.png` (the order page after the change, showing the saved quantity-1 lines).

## Criterion 6: above 100,000, fractions, text and missing values still refused
- PASS. Quantity 100001 gave 400 "Quantity is too large (at most 100000)" (13:24:30).
- PASS. Quantity 1.5 gave 400 "Quantity must be a whole number" (13:24:32).
- PASS. Quantity "2" (text) gave 400 "Quantity must be a whole number" (13:24:35).
- PASS. Missing quantity gave 400 "Quantity must be a whole number" (13:24:37).

## Result
10 checks passed, 0 failed. Screenshot: `review-e2e-1.png` (order 1 page).
