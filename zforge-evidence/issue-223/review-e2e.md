# End to end: storage place of a product (issue-223)

App checked at http://127.0.0.1:3000 with the review sign-in session for the admin account.

| # | Criterion | Check | Result |
|---|---|---|---|
| 1 | Optional place up to 20 characters is accepted and stored | POST /api/products with place `A-03-2`, and with a 20-character place | Pass: 201, place answered and stored |
| 2 | No place stores the empty text | POST /api/products without place | Pass: 201, place `""` |
| 3 | Every product answer has `place` | GET /api/products; POST answers | Pass: each product has `place` |
| 4 | List ordered by place, then code | GET /api/products; GET /products (HTML) | Pass: API order is `12345678901234567890`, `A-03-2`, then the unplaced product; the page has a Place column after Name, the same row order, and the add form has no place input |
| 5 | Unplaced products come last | GET /api/products | Pass: the product with no place is last |
| 6 | Place longer than 20 characters refused | POST /api/products with a 21-character place | Pass: 400 `invalid_input`; the product is not in the list |
| load | Concurrent creates of one code | `review burst`: 20 creates and 20 list reads at once | Pass: 1 created, 19 refused 409, no 5xx; read-back shows one row |

Screenshot `review-e2e-1.png` shows the sign-in page: the screenshot command has no session, so it cannot show the signed-in products table. The page checks above use the HTML returned by `review http GET /products` instead.
