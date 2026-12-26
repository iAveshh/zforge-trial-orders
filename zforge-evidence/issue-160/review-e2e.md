# End to end review

Checked over HTTP in the running app, signed in as the review staff account, with five products made for the review. No screenshots were taken: the products page needs a session and the screenshot command takes no cookie.

1. Pass: `GET /products` answered 200 and showed 1234.50 as `1235`, 1234.49 as `1234` and 100.00 as `100`. `GET /products?q=REV-123450` also showed `1235`.
2. Pass: `GET /products` showed 99.99 as `99.99` and 0.29 as `0.29`.
3. Pass: `GET /api/products` answered 200 with `priceCents` 123450 for the product priced 1234.50.
4. Pass: for an order of 2 pieces at 20% tax, `GET /orders/1` and `GET /invoices/1` answered 200 with unit price `1234.50`, net `2469.00`, tax `493.80` and total `2962.80`.

Also seen: a tax rate of 100.00% still shows as `100.00%` on the products page.
