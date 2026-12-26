# End to end checks

Requests were sent with the admin session of the review app. Test data: products of 123450, 123449, 10000, 9999 and 29 cents, and one placed and invoiced order for 2 pieces of the 1234.50 product.

1. Pass. `GET /products` showed `1235`, `1234` and `100`. `GET /products?q=REV-123450` showed `1235`.
2. Pass. `GET /products` showed `99.99` and `0.29`.
3. Pass. `GET /api/products` returned `priceCents` 123450.
4. Pass. `GET /orders/1` and `GET /invoices/1` showed the unit price `1234.50`, net `2469.00`, tax `493.80` and total `2962.80`.

Also checked: a tax rate of 100.00% still shows as `100.00%`.

Not checked visually: the screenshot command has no session, so `review-e2e-1.png` shows the sign-in page, not the products page. The results above come from the HTML of the signed-in responses.
