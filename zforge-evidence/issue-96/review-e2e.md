# End to end review, issue-96 (PR 111)

The app ran at http://127.0.0.1:3000 (GET /health: 200, database and invoice service ok). Requests went through `review http` with the admin, staff and customer cookies listed in the app log; the cookie values are not repeated here. The database was empty at the start, so the test customer, product and orders were created during this review.

## Criterion 1: optional discount code, at most 20 characters, refused above

1. pass: POST /api/orders with a 21-character code: 400 invalid_input, "Discount code is too long (at most 20 characters)".
2. pass: POST /api/orders with a 20-character code: 201, discountCode returned unchanged (order 1).
3. pass: POST /orders (form) with a 21-character code: 400, page text "Discount code is too long (at most 20 characters)".
4. pass: POST /orders (form) with discountCode FORM-2026: 303 to /orders/4, and the order lists the code.
5. pass: GET /orders/new: input name="discountCode" maxlength="20".

## Criterion 2: discountCode in the API, the stored code or null

6. pass: POST /api/orders with FLYER-2026: discountCode FLYER-2026 (order 2).
7. pass: POST /api/orders with a blank code "   ": discountCode null (order 3).
8. pass: GET /api/orders lists orders 1 to 4 with their codes or null.

## Criterion 3: the order page shows the code

9. pass: GET /orders/2 as admin: `<dt>Discount code</dt> <dd>FLYER-2026</dd>`.
10. pass: GET /orders/2 as the customer account review-customer: the same row.

Screenshot review-e2e-1.png: the browser held no session, so it shows the sign-in page. It is not evidence for this criterion; checks 9 and 10 are the evidence.

## Criterion 4: orders from before the change show null and no code

11. pass: order 3, made with no code: discountCode null in GET /api/orders, and GET /orders/3 has no Discount code row. No order from before the migration exists in the review database; the pre-migration case is covered by the migration test in the trusted test output, which passed.

## Criterion 5: the code changes no price, total or invoice

12. pass: orders 2 (with code) and 3 (without) each had one line (REV-1, quantity 2, 1250 cents, tax 2000), were placed and invoiced: INV-2026-00001 and INV-2026-00002 both net 3250, tax 500, total 3750.

Totals: 12 passed, 0 failed.
