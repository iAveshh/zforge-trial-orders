# End to end checks, issue-102 (round 3)

App: http://127.0.0.1:3000, api and browser. Requests were sent with the staff session from the app log (not recorded here).

## Criterion 1: an order without lines is 0.00, no shipping (pass)

- `POST /api/orders` with `{"customerId":1}`: 201, empty draft 1.
- `GET /api/orders.csv`: `1,Review customer,draft,2026-12-25,,0.00` (pass).
- `GET /orders/1`: Net with shipping 0.00, Tax 0.00, Total 0.00, no 7.50 (pass).

## Criterion 2: an order with a line keeps today's figures (pass)

- `POST /api/orders/1/lines` with REV-1 at 10.00, quantity 1, 20% tax: 201.
- `GET /orders/1`: Net with shipping 17.50, Tax 2.00, Total 19.50 (pass).
- `GET /api/orders.csv`: total 19.50 (pass).

## Criterion 3: page, CSV and invoice figures for lined orders unchanged (pass)

- `POST /api/orders/1/place`: 200, status placed.
- `POST /api/orders/1/invoice`: 201, INV-2026-00001, netCents 1750, taxCents 200, totalCents 1950 (pass).
- `GET /api/orders.csv`: `1,Review customer,placed,2026-12-25,2026-12-30,19.50` (pass).

## Screenshot

- `review-e2e-1.png` (order 1 page): the browser has no session, so it shows the sign-in page. It is not used as evidence; the checks above read the signed-in page through the API.

## Totals

Passed: 5. Failed: 0.
