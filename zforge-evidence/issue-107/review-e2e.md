# End to end review, issue-107 (round 2)

App checked at http://127.0.0.1:3000 with the admin session from the app log (review http). Test customers were created through POST /api/customers in the throwaway review database.

| Criterion | What was sent | Result |
| --- | --- | --- |
| 1 | GET /customers | pass: header cells Name, Short, Email, Address |
| 2 | GET /customers | pass: HH, HH, empty, IAIC, RC match shortCode(name) |
| 3 | POST /api/customers 'Harbour Hardware' (201), then GET /customers | pass: HH |
| 4 | GET /customers with Harbour Hardware (id 2) and Hot Hub (id 3) | pass: both HH |
| 5 | POST /api/customers '!!!' (201), then GET /customers | pass: empty Short cell, page 200 |
| 6 | POST /api/customers '<i>Ann</i> & "Co"' (201), then GET /customers | pass: name escaped, Short cell IAIC, no raw markup |
| 7 | GET /customers, GET /customers/1 | pass: Name, Email, Address cells and the add-customer and price-list forms render |
| 8 | GET /api/customers | pass: 200, no short key |
| 9 | Trusted test output and build output (test-output.txt) | pass: not an app request; see test-output.txt |

Screenshot: `review-e2e-1.png` was taken of /customers, but the browser was not signed in, so it shows the sign-in page. It is not evidence for any criterion; the checks above use the signed-in API responses instead.

Totals: 8 criteria checked against the running app, 8 passed, 0 failed. Criterion 9 was checked from the trusted test and build output.
