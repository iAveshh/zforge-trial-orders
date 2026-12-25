# End to end check: issue-105 (PR 127)

App: http://127.0.0.1:3000 (ready at /health). Requests sent with review http, using the admin, staff and customer Cookie headers from the app log. Set-up: product REV-1 (id 1), draft orders 1 to 7 for customer 1.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | staff POST /api/orders/3/cancel (placed) | pass | 403 not_allowed; orders 4 and 5 stay placed |
| 2 | staff POST /orders/4/cancel (form, placed) | pass | 403, data-code="not_allowed"; order 4 stays placed |
| 3 | staff GET /orders/3 (placed) | pass | no form action="/orders/3/cancel" |
| 4 | staff GET /orders/1 (draft), then staff form cancel | pass | button present; 303 to /orders/1; order 1 cancelled |
| 5 | staff POST /api/orders/2/cancel (draft) | pass | 200, cancelled |
| 6 | admin cancel of draft 7 and placed 3 | pass | 200, cancelled both |
| 7 | admin GET /orders/3 (placed) | pass | form action="/orders/3/cancel" present |
| 8 | customer POST /api/orders/4/cancel | pass | 403 not_allowed; order 4 stays placed |
| 9 | admin POST /api/orders/5/cancel (invoiced) | pass | 409 invoiced; order 5 stays placed |
| 10 | staff POST /api/orders/6/cancel (shipped) | pass | 409 wrong_status |
| 11 | staff POST /api/orders/5/cancel (invoiced, placed) | pass | 403 not_allowed; order 5 stays placed |

Screenshot: review-e2e-1.png shows the sign-in page, because the browser has no session. The signed-in page checks for criteria 3, 4 and 7 were made with review http, and the HTML of each response was read.

Criterion 12 (tests and build) is not an end to end check; it rests on the trusted test-result.json and test-output.txt.

Totals: 11 passed, 0 failed.
