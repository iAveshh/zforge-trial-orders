# End to end: issue-223 (PR 229)

The app answered at http://127.0.0.1:3000, but the sign-in helper failed in this run ("No try-out sessions: sign in is not possible in this run", zforge-work/e2e/app.log). Every request without a session answers 401 sign_in_required, and the screenshot shows the sign-in page. No criterion could be checked signed in, so each one is proven by its passing test instead.

## Requests sent

- `GET /api/products`: 401 sign_in_required. Not a check of criteria 3, 4 or 5.
- `POST /api/products` with a 21-character place: 401 sign_in_required. Not a check of criterion 6.
- `POST /api/products` with place A-03-2: 401 sign_in_required. Not a check of criterion 1.
- `screenshot /products` (review-e2e-1.png): the sign-in page. Not a check of the products page.

## Criteria

1. Optional place of at most 20 characters is stored. Pass, by test: "accepts a place and answers it" (test/product-place.test.ts).
2. No place stores the empty text. Pass, by test: "stores the empty text when no place is given".
3. GET /api/products returns place. Pass, by test: "lists the place of each product and answers it on add and on scan".
4. List ordered by place, then code, on the page and in the API. Pass, by test: "lists by place, then by code, with the unplaced products last" for the API; "lists the product with a place before the one without, on the page" (test/products-place-page.test.ts) for the page.
5. Unplaced products last. Pass, by test: "lists by place, then by code, with the unplaced products last".
6. A place over 20 characters is refused with invalid_input and nothing is added. Pass, by test: "refuses a place of 21 characters with invalid_input and adds nothing".

Live: 0 of 6 criteria checked on the running app. The sign-in helper must work for a signed-in check.
