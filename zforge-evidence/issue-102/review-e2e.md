# End to end review, issue-102 (PR 108)

The app ran at http://127.0.0.1:3000 (health URL from zforge.yaml). Requests were sent with the admin Cookie from zforge-work/e2e/app.log. Test data created in the throwaway database: customer 1, product REV-1 (id 1), order 1 (empty draft), order 2 (one line, placed, invoiced as INV-2026-00001).

## Criterion 1: empty order costs 0.00, no shipping (pass)

- `POST /api/orders` with `{"customerId":1}` returned 201, order 1 with no lines.
- `GET /api/orders.csv` returned the row `1,Review customer,draft,2026-12-25,,0.00`.
- `GET /orders/1` returned Net, with shipping 0.00; Tax 0.00; Total 0.00; no 7.50 on the page.
- Screenshot `review-e2e-1.png` was taken of `/orders/1` but the browser was not signed in, so it shows the sign-in page. It does not show the order page and is not used as evidence.

## Criterion 2: an order with a line keeps today's totals (pass)

- Order 2 with one line (REV-1, 10.00, tax 20%): `GET /orders/2` showed Net with shipping 17.50, Tax 2.00, Total 19.50.
- Order 2 placed, then `POST /api/orders/2/invoice` returned netCents 1750, taxCents 200, totalCents 1950.

## Criterion 3: page, CSV and invoice figures for orders with lines unchanged (pass)

- `GET /api/orders.csv` after placing order 2: `2,Review customer,placed,2026-12-25,2026-12-30,19.50`, equal to the invoice total of 1950.

## Not exercised

- The order page was checked as HTML from the API, not in the browser, so no page screenshot shows the figures.
