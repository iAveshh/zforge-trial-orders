# End to end: issue-28 (returns API), round ai-review

The app was running at http://127.0.0.1:3000 (`/health` answered 200, database ok, invoice service ok). I exercised it with `node .zforge/zforge.mjs review http` and `review screenshot` only.

Fixtures created in the running app for these checks: customer 1, product 1 (stock 10), order 1 (3 pieces, placed and shipped), order 2 (an unshipped draft).

| Criterion | Check | Result |
|---|---|---|
| 1, 2 | POST /api/orders/1/returns, unopened, line 1 qty 2 -> 201 `{id:1,orderId:1,state:"unopened",lines:[{lineId:1,quantity:2}],refundCents:799}` (2 x 333 + 20% tax = 799, no shipping) | pass |
| 1, 2 | POST damaged, line 1 qty 1 -> 201, `refundCents:400` (1199 - 799) | pass |
| 3 | POST 2 more pieces on line 1 (3 shipped, 2 already returned) -> 409 `return_not_allowed`, "more pieces than were shipped and not yet returned" | pass |
| 3 | POST return on unshipped draft order 2 -> 409 `return_not_allowed`, "Only a shipped order can be returned. The order has no shipment." | pass |
| 4 | POST `state: "refund"` -> 400 `invalid_input`, "State must be unopened or damaged" | pass |
| 4 | POST `lineId: 1.5` -> 400 `invalid_input`, "Line must be a whole number" | pass |
| 5 | POST /api/orders/999999/returns -> 404 `not_found` | pass |
| 5 | GET /api/orders/999999/returns -> 404 `not_found` | pass |
| 6 | GET /api/products after the unopened return: stock 9 (7 + 2) | pass |
| 7 | GET /api/products after the damaged return: stock still 9 | pass |
| 9 | GET /api/orders/1/returns -> 200, two returns in id order (ids 1 and 2), each identical to its POST answer (799, 400) | pass |
| 10 | docs/api.md read: Returns section and the `return_not_allowed` row (see findings.json) | read, not run live |
| 8 | Two simultaneous returns: not run live (the command sends one request at a time); covered by the trusted test run and by the code path | not run live |
| 11 | `bash scripts/test.sh` and `npm run build`: trusted results (exit 0, 356 tests) | trusted results, not run here |

Screenshot: `review-e2e-1.png` (the shipped order page /orders/1 renders with status shipped, its line and its e-mails; the change adds no page, so it shows the order page unchanged).

Passed: 12 checks. Failed: 0.
