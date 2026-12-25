# End to end review, issue-105 (PR 127)

App at http://127.0.0.1:3000 (started by zforge; ready at /health). Sessions taken from the review log for the admin, staff and customer accounts. Requests sent with `node .zforge/zforge.mjs review http`. The review product (id 1) and orders 1 to 9 were created through the API for these checks.

| Criterion | Check | Result |
|---|---|---|
| 1 | POST /api/orders/3/cancel as staff (placed) -> 403 not_allowed; order 3 still placed | pass |
| 2 | POST /orders/4/cancel as staff (placed, form) -> 403 page with data-code="not_allowed"; order 4 still placed | pass |
| 3 | GET /orders/4 as staff (placed): no form action=/orders/4/cancel | pass |
| 4 | GET /orders/1 as staff (draft): Cancel order button; POST /orders/1/cancel -> 303, order cancelled | pass |
| 5 | POST /api/orders/2/cancel as staff (draft) -> 200, cancelled | pass |
| 6 | POST /api/orders/9/cancel (draft) and POST /api/orders/5/cancel (placed) as admin -> 200, cancelled | pass |
| 7 | GET /orders/5 as admin (placed): Cancel order button present | pass |
| 8 | POST /api/orders/3/cancel as customer -> 403 not_allowed | pass |
| 9 | POST /api/orders/6/cancel as admin (invoiced) -> 409 invoiced; order stays placed | pass |
| 10 | POST /api/orders/7/cancel as staff (shipped) -> 409 wrong_status | pass |
| 11 | POST /api/orders/8/cancel as staff (invoiced, placed) -> 403 not_allowed; order stays placed | pass |
| 12 | Not an end to end check: the trusted test-result.json and test-output.txt show `bash scripts/test.sh && npm run build` exit 0 | (see criteria) |

Screenshot: `review-e2e-1.png` was taken of /orders/4 without a session cookie, so it shows the sign-in page and is not evidence for any criterion. The checks above rely on the HTTP responses, not on that image.

Counts: criteria 1 to 11 checked end to end, 11 passed, 0 failed.
