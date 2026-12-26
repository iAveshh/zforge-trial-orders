# End to end checks

Run against the app at http://127.0.0.1:3000, signed in as the review admin, with warehouses Main and East. The screenshot command sends no session, so `/products` showed the sign-in page (`review-e2e-1.png`); the products page was read as HTML with the session instead.

1. Pass. `GET /api/products`: `available` was stock minus the lines of placed orders; draft, cancelled and shipped orders were not subtracted. The search (`?q=`) gave the same numbers.
2. Pass. `GET /products`: an Available column with the API's numbers, including -1.
3. Pass. `POST /api/orders/4/place` with 3 available and 4 needed over two lines: 409 `not_enough_stock`. The order page still showed a draft with no warehouse, delivery date or e-mail.
4. Pass. `POST /api/orders/7/place`, 5 needed with 3 in Main and 3 in East: 409 `not_enough_stock`.
5. Pass. `POST /api/orders/8/place`, lines of 2 and 1: went to East. The next order went to Main, because East had nothing free.
6. Pass. Burst of 5 placings of 2 pieces for 7 pieces: 3 answered 200, 2 answered 409, and available ended at 1.
7. Pass. After cancelling placed order 2, available went from 3 to 6 and the order refused in 3 was placed (200).
8. Pass. `POST /api/orders/3/ship`: stock went from 10 to 6, available stayed 3.
9. Pass. `POST /api/transfers` of 4 with 3 free: 409 `not_enough_stock`, counts unchanged. The warehouse page form also answered 409, for 3 with 2 free.
10. Pass. `POST /api/products/2/stock` below the reserved pieces: 200, and available was -1.
11. Pass. Main 1 with 5 reserved and East 3: available -1, and an order for 2 answered 409 `not_enough_stock`.

Load: a burst of 60 placings, transfers and product lists, and one of 45 opposite transfers and refused placings, gave no 5xx and no timeout. In the first, 6 orders took all 12 pieces of each of the two products, so all 18 transfers answered 409. In the second, 28 transfers succeeded and the total stayed 6.
