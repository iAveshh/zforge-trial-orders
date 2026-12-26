# End to end checks

Run against the app at http://127.0.0.1:3000, signed in as the review admin, with warehouses Main and East. The screenshot command sends no session, so `/products` showed the sign-in page (`review-e2e-1.png`); the products page was read as HTML with the session instead.

1. Pass. `GET /api/products`: `available` was stock minus the lines of placed orders; a draft, a cancelled and a shipped order were not subtracted.
2. Pass. `GET /products`: an Available column with the API's numbers, including -1.
3. Pass. `POST /api/orders/5/place` with 0 available and 3 needed: 409 `not_enough_stock`. The order page still showed a draft with no warehouse, delivery date or e-mail.
4. Pass. `POST /api/orders/8/place`, 5 needed with 3 in Main and 3 in East: 409 `not_enough_stock`.
5. Pass. `POST /api/orders/9/place`, lines of 2 and 1: went to East. The next order went to Main, because East had nothing free.
6. Pass. Burst of 10 placings for 7 pieces: 7 answered 200, 3 answered 409, and available ended at 0.
7. Pass. After cancelling placed orders 2 and 4, the order refused in 3 was placed (200).
8. Pass. `POST /api/orders/3/ship`: stock went from 10 to 7, available stayed 0.
9. Pass. `POST /api/transfers` of 3 with 2 free: 409 `not_enough_stock`, counts unchanged. The warehouse page form gave the same answer.
10. Pass. `POST /api/products/5/stock` below the reserved pieces: 200, and available was -1.
11. Pass. Main 1 with 5 reserved and East 3: available -1, and an order for 2 answered 409 `not_enough_stock`.

Load: a burst of 55 placings and transfers over the same two products gave no 5xx and no timeout. All 8 orders of that burst were placed from Main, and the counts read back there (28 and 10) covered the 24 and 8 reserved pieces.
