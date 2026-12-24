# End to end check: issue-28 (PR 60)

The app ran at http://127.0.0.1:3000 (`aiReview.e2e.ready`). Its database was empty, so this review first seeded one product (id 1, stock 10, 333 cents, 20% tax), one customer (id 1), and one order (id 1) with 3 pieces of product 1, which it placed and shipped through the API. Only `api` was needed: the change adds no page, so no browser screenshot was taken.

| # | Criterion | Request | Result | Pass or fail |
|---|---|---|---|---|
| 1 | 1 | POST /api/orders/1/returns, unopened, 2 pieces | 201, id 1, refundCents 799 | pass |
| 2 | 2 | same return (799 = 666 + 133 tax); POST damaged 1 piece | 201, refundCents 400 (1199 - 799), no shipping | pass |
| 3 | 3 | POST return on draft order 1 (not shipped) | 409 return_not_allowed, no shipment | pass |
| 3 | 3 | POST 1 piece after 3 shipped and 3 returned | 409 more pieces than shipped and not yet returned | pass |
| 4 | 4 | POST state `refund` | 400 invalid_input | pass |
| 4 | 4 | POST lineId 1.5 | 400 invalid_input | pass |
| 5 | 5 | POST /api/orders/999999/returns | 404 not_found | pass |
| 5 | 5 | GET /api/orders/999999/returns | 404 not_found | pass |
| 6 | 6 | GET /api/products after unopened return | stock 9 (10 - 3 shipped + 2 returned) | pass |
| 7 | 7 | GET /api/products before and after damaged return | stock 9 both times | pass |
| 9 | 9 | GET /api/orders/1/returns | 200, two returns in id order, refunds 799 and 400 equal the POST answers | pass |

Criterion 8 (simultaneous returns) was not exercised live, because the review sends its requests one at a time. It is checked by reading the code (`lockOrder` before the rule check) and by the passing test in `test/returns-api.test.ts`. Criteria 10 and 11 were checked by reading `docs/api.md` and by the trusted test result.

Checks passed: 11. Checks failed: 0. Evidence: API responses above, no screenshots.
