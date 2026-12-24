# End to end check: issue-4 (product search)

The app at http://127.0.0.1:3000 answered `/health` (200). Six products were seeded through `POST /api/products` (plus one with HTML in its name), then each criterion was checked with `review http` and `review screenshot`.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | `GET /products?q=bolt` shows only BOLT-M6 | pass | review-e2e-1.png, page markup |
| 2 | `GET /api/products?q=bolt` returns the matching products in the same shape | pass | API response, HTTP 200 |
| 3 | `q=BOLT` and `q=bolt` return the same JSON | pass | two API responses, identical |
| 4 | Search box holds `bolt` on `/products?q=bolt` | pass | review-e2e-1.png |
| 5 | `q=<b>bold</b>` shown escaped; product name `<i>tag</i>` shown as text | pass | page markup for both |
| 6 | No q, empty q and spaces-only q return all products | pass | API responses |
| 7 | `q=%25` returns PCT-1 only; `q=_` returns UND_1 only | pass | API responses |
| 8 | `q=640` (price) and `q=120` (stock) return nothing | pass | API responses |
| 9 | 201-character q and NUL q refused with invalid input on API and page | pass (page 201-char case from the named test) | 400 responses and messages |
| 10 | `q=%20bolt%20` matches bolt; `q=%20%20` shows all | pass | API responses |
| 11 | GET form to /products with q input and Search button; submission returns matches | pass | page markup, screenshot |

Not exercised: the `//` request path (the client refuses that path, so the test named "answers a request whose path starts with two slashes" is the only evidence). No browser click on the Search button; the GET form was checked by its markup and by the GET it produces.

Summary: 11 criteria passed, 0 failed.
