# End to end checks: issue-102 (PR 108)

The app was running at http://127.0.0.1:3000 (the `aiReview.e2e.ready` URL). Requests were sent with the admin Cookie header from `zforge-work/e2e/app.log`. The shared test database is thrown away after the review.

## Criterion 1: an order without lines is 0.00, with no shipping (pass)

- `POST /api/orders` (customer 1): 201, empty draft order 1.
- `GET /api/orders.csv`: `1,Review customer,draft,2026-12-25,,0.00`.
- `GET /orders/1` (API, HTML): Net with shipping 0.00, Tax 0.00, Total 0.00, no lines, no 7.50.
- Screenshot `review-e2e-1.png`: the browser had no session, so it shows the sign-in page, not the order. The figures above come from the signed-in API response, so this screenshot does not check criterion 1.

## Criterion 2: an order with a line keeps its totals (pass)

- `POST /api/orders` (order 2), `POST /api/orders/2/lines` (REV-2, quantity 1, unit 10.00, tax 20%).
- `GET /orders/2` (API, HTML): Net with shipping 17.50, Tax 2.00, Total 19.50.
- Screenshot `review-e2e-2.png`: the same sign-in page as `review-e2e-1.png`; it does not check criterion 2.

## Criterion 3: page, CSV and invoice figures for orders with lines are unchanged (pass)

- `POST /api/orders/2/place`: 200, warehouse Main, delivery 2026-12-30.
- `POST /api/orders/2/invoice`: 201, INV-2026-00001, net 1750, tax 200, total 1950.
- `GET /api/orders.csv`: `2,Review customer,placed,2026-12-25,2026-12-30,19.50`, which equals the invoice total.

Totals: 3 passed, 0 failed.
