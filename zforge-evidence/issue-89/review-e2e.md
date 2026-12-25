# End to end: issue-89 (filter the order list by status)

App: http://127.0.0.1:3000 (ready). Requests sent with `review http` using the admin and customer session Cookie headers from the app log. The database was empty at the start, so I seeded it through the API (one product, a second customer, and seven orders covering draft, placed, shipped and cancelled, with one placed order of customer 2).

| # | Criterion | What was sent | Result |
|---|-----------|---------------|--------|
| 1 | 1 | GET /orders?status=placed (admin) | pass: #7, #6, #3 only |
| 2 | 1 | GET /orders?status=draft (admin) | pass: #2, #1 only |
| 3 | 1 | GET /orders?status=shipped (admin) | pass: #4 only |
| 4 | 1 | GET /orders?status=cancelled (admin) | pass: #5 only |
| 5 | 2 | GET /orders?status=placed and GET /orders (admin) | pass: All is a link on the filtered page, Placed is plain text; status links present; unfiltered All is plain text (accepted decision) |
| 6 | 3 | GET /orders (admin, no status) | pass: #7 to #1, all seven orders |
| 7 | 4 | GET /orders?status=unknown (admin) | pass: all seven orders |
| 8 | 6 | GET /orders?status=placed (customer 1) | pass: #7 and #3 only, no New order, status links present |
| 9 | 6 | GET /orders?status=unknown (customer 1) | pass: own orders only (#7, #5, #4, #3, #1), no New order |
| 10 | 7 | GET /api/orders?status=placed and GET /api/orders | pass: same seven orders |
| 11 | 7 | GET /api/orders.csv?status=placed and GET /api/orders.csv | pass: same seven rows |
| 12 | 5 | GET /orders?sort=total (admin) and GET /orders?status=placed (admin) | pass in parts: sort=total lists #7 (52.50), #6, #4, #3 (22.50 each), #5, #2, #1 (0), so its placed rows are #7, #6, #3; the placed filter lists #7, #6, #3; sort links on the filtered page keep status=placed. The combined URL itself is not exercised (row below). |
| - | 5 | GET /orders?status=placed&sort=total | not exercised: the review command refuses `&`, and `%26` arrives as one unknown value (it shows every order). Covered only by the trusted test, which passed. |

Pass: 12. Fail: 0. Not exercised: 1 (criterion 5, combined request).

Screenshot: `review-e2e-1.png` was taken without a session cookie (the screenshot command sends none), so it shows the sign-in page. It is not evidence for the list. All checks above used the HTTP responses.
