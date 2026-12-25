# End to end review, issue-107 (PR 117)

App at http://127.0.0.1:3000 (ready at /health). Checks sent with `review http` (api) using the admin session Cookie from app.log. Test customers were created in the review database only.

| Criterion | Check | Result | Evidence |
|---|---|---|---|
| 1 | GET /customers, header cells | pass | Name, Short, Email, Address in order (response body) |
| 2 | GET /customers, Short cell of each row | pass | !!! empty; Harbour Hardware HH; Hot Hub HH; <i>Ann</i> & "Co" IAIC; Review customer RC |
| 3 | POST /api/customers "Harbour Hardware" then GET /customers | pass | id 2 (201); row shows HH |
| 4 | "Harbour Hardware" and "Hot Hub" | pass | both rows show HH |
| 5 | POST /api/customers "!!!" then GET /customers | pass | id 4 (201); empty Short cell; page 200 |
| 6 | POST /api/customers "<i>Ann</i> & \"Co\"" then GET /customers | pass | name escaped (&lt;i&gt; &amp; &quot;); Short IAIC |
| 7 | GET /customers and GET /customers/1 | partly checked | Name, Email, Address, Add a customer form and Save price list form render. Existing test assertions not compared: diff empty, see criteria |
| 8 | GET /api/customers | pass | 200, no short key |
| 9 | Not an e2e check | see test-output.txt | tests and build exit 0 |

Screenshot: `review-e2e-1.png` was taken of `/customers` without a session, so it shows the sign-in page, not the table. It is not evidence for the table; the HTML responses above are.

Not exercised: the browser view of the new column (visual layout).

Counts: 7 passed, 0 failed.
