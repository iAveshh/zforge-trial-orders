# End to end check: issue-96, PR 111

App: http://127.0.0.1:3000 (running). Used: api (`review http`) and browser (`review screenshot`). Sessions: admin, staff and customer cookies from `zforge-work/e2e/app.log`.

## Criterion 1: optional discount code, at most 20 characters, refused when longer

- POST /api/orders with 21 characters (admin): 400 invalid_input, "Discount code is too long (at most 20 characters)". PASS
- POST /api/orders with 20 characters (admin): 201, code kept (order 1). PASS
- POST /orders with 21 characters (urlencoded form, admin): 400, same message, no order created. PASS
- POST /orders with a valid code (admin): 303 to /orders/3. PASS
- GET /orders/new: input name="discountCode" maxlength="20". PASS

## Criterion 2: the order carries discountCode, the code or null

- Order 1 (20-character code): discountCode echoed. PASS
- Order 2 (no code): discountCode null. PASS
- Blank code "   " (order 2 request body with blank value): discountCode null. PASS
- GET /api/orders: each order shows its code or null (orders 1 to 3). PASS

## Criterion 3: the order page shows the code

- GET /orders/1 as the customer account: "Discount code" row with AAAAAAAAAAAAAAAAAAAA. PASS
- Browser screenshot of /orders/1 (review-e2e-1.png): shows the sign-in page, since the browser holds no session. Not counted as evidence; the API check above covers the page.

## Criterion 4: orders made before the change

- Order 2 (no code): discountCode null in GET /api/orders; GET /orders/2 has no Discount code row. PASS
- No pre-change order exists in the review database. The pre-migration path rests on the trusted migration test, which passed (test-output.txt).

## Criterion 5: the code changes no price, total or invoice

- Orders 1 (code) and 2 (no code), same line (REV-1, quantity 2, 1250, tax 2000), placed and invoiced: INV-2026-00001 and INV-2026-00002, both net 3250, tax 500, total 3750. PASS

## Totals

- Passed: 10. Failed: 0. The browser screenshot is not counted.
