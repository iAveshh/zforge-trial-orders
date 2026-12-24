# End to end: issue-35 (PR 61), app at http://127.0.0.1:3000

Setup through the API: products 1 (REV-A, 500) and 2 (REV-B, 900); customer 1 with price list 1 (product 1 at 420); customer 2 with no list; order 1 (customer 1) and order 2 (customer 2).

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | POST /api/orders/1/lines {productId 1, quantity 2}, list customer | pass (201, unitPriceCents 420) | response in this run |
| 2 | POST /api/orders/1/lines {productId 2, quantity 1}, product not on list | pass (201, unitPriceCents 900) | response in this run |
| 3 | POST /api/orders/2/lines {productId 1, quantity 2}, customer with no list | pass (201, unitPriceCents 500) | response in this run |
| 4 | Set list price of product 1 to 470, remove customer 1's list, place order 1 | pass (line stays 420; /api/orders.csv total 28.38 before and after) | GET /api/orders.csv before and after |
| 7 | POST /api/orders/2/lines {productId 999999} | pass (404 not_found, no line saved) | response in this run |
| 8 | POST /api/orders/1/lines on placed order 1 | pass (409 not_draft, total unchanged) | response in this run |
| browser | GET / (home page) | pass (page renders with its counts) | review-e2e-1.png |

Not exercised through the app: criterion 5 (no API route changes a product price; checked by the test that updates products.price_cents), criterion 6 (needs a second database connection; checked by the test that holds an open change), criterion 9 (documentation; checked by reading docs/api.md and README.md), criterion 10 (checked from the trusted test and build results). Their verdicts are in findings.json.

The app started; no e2e check failed.
