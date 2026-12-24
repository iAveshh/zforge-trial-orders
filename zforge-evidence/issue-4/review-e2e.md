# End to end review, issue-4

The app ran at http://127.0.0.1:3000 (the start succeeded; zforge-work/e2e/app.log shows "Order desk on http://127.0.0.1:3000").

The app's database was empty, so the review seeded test products through `POST /api/products` (BOLT-M6, NUT-M6, wsh-10, PCT-1 "Coating 100% solids", UND_1, ZZ-9, and TAG-1 named `<i>tag</i>`). Those rows exist only in the review sandbox database.

## Criteria

1. `/products?q=bolt` and `/api/products?q=bolt`: only BOLT-M6. Screenshot review-e2e-1.png. **Pass**
2. `GET /api/products?q=bolt`: `products` array with BOLT-M6, same fields as the full list. **Pass**
3. `q=BOLT` and `q=bolt` return identical responses. **Pass**
4. `/products?q=bolt`: search box value="bolt"; screenshot review-e2e-1.png. **Pass**
5. `q=<b>bold</b>` shown as escaped text in the box; product named `<i>tag</i>` shown escaped in the table. **Pass**
6. No `q`, `q=` and `q=%20%20` return all products (API and page). **Pass**
7. `q=%25` returns only PCT-1; `q=_` returns only UND_1. **Pass**. A raw `+` in the URL is read as a space (`q=Hex+bolt` matches; `q=Hex%2Bbolt` does not). That is an open decision (d-1), not a failure of the `%` and `_` requirement.
8. `q=640` and `q=120` (price and stock of BOLT-M6) return no products. **Pass**
9. A 201-character `q` and `q=a%00b` return 400 `invalid_input` on the API and a 400 error page on `/products`, with the messages from `readText`. **Pass**
10. `q=%20bolt%20` returns the same as `q=bolt`; `q=%20%20` returns all products. **Pass**
11. The page has a GET form to `/products` with `input type="search" name="q"` and a Search button; `/products?q=bolt` shows the filtered result. **Pass**

## Counts

Passed: 11. Failed: 0.
