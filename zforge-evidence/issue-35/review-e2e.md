# End to end review, issue-35 (PR 61)

App: http://127.0.0.1:3000 (started by zforge; the ready check passed). Used: api. Browser: not used, since no criterion needs a page; no screenshot was taken.

Test data created through the review API (unique codes RV35-W1, RV35-W2): products 1 and 2, price list 1 (product 1 at 420, later 470), customers 1 (on the list, later removed) and 2 (no list), orders 1 and 2.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | POST /api/orders/1/lines, product 1 on the list | pass | 201, unitPriceCents 420 |
| 2 | POST /api/orders/1/lines, product 2 not on the list | pass | 201, unitPriceCents 900 |
| 3 | POST /api/orders/2/lines, customer with no list | pass | 201, unitPriceCents 500 |
| 4 | list price set to 470, list removed, then place order 1 | pass | line stays 420; order 1 total 28.38 before and after (GET /api/orders.csv); no screenshot |
| 7 | POST /api/orders/2/lines, product 999999 | pass | 404 not_found; a following valid line gives exactly 2 lines on order 2 |
| 8 | POST /api/orders/1/lines on the placed order 1 | pass | 409 not_draft; order 1 total unchanged |

Not exercised through the app, checked by the tests and by reading the code (no API route exists):
- 5 (product price change does not change a line): test in test/order-line-prices.test.ts, passed in the trusted test output.
- 6 (concurrent uncommitted list change): test in test/order-line-prices.test.ts, passed in the trusted test output.
- 9 (docs): read docs/api.md:96 and README.md:47.
- 10 (tests and build): zforge-evidence/issue-35/test-result.json, exit 0.

Totals: 6 passed, 0 failed.
