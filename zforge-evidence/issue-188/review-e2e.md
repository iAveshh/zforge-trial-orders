# End to end checks

Sent with `review http` to the running app, signed in as the review admin. The database started with no products; six were added with `POST /api/products` (each 201).

- AC1: pass. Six products, `GET /products`: 200, `6 products` between the search form and the table.
- AC2: pass. `GET /products` with q=bolt: `2 of 6 products`, rows Hex bolt and Long bolt only.
- AC3: pass. `GET /products` with q=zzz: `0 of 6 products`, no rows.
- AC4: pass. With one product: `1 product` with no search, `1 of 1 product` with q=bolt.
- AC5: pass. Before any product was added: `0 products`.
- AC6: pass. Six products, q empty and q of two spaces: `6 products` each.
- AC7: pass. `GET /api/products` with q=bolt: 200, only the key `products`, two products. `GET /`: Products 6.

Also checked: the products page still answers 403 to a customer account.

Not done: a look in the browser. `review screenshot` stopped with a usage error (no Playwright directory is set), so there are no screenshots; the page was checked from its HTML. No burst was sent, because the change only adds a read.
