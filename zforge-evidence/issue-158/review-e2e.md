# End to end check of issue-158

Sent to the running app with `review http`, signed in as staff and as customer 1. Set up through the API: a product, two more customers, and one placed and invoiced order for each of the three customers.

- AC1, pass: `GET /invoices/2` (staff; customer with a second address line) answers 200 with `Harbour Hardware<br>1 Quay Street<br>Unit 4<br>Portmouth PM1 2AB<br>UNITED KINGDOM`.
- AC2, pass: `GET /invoices/1` (no second address line) answers 200 with `Review customer<br>1 Quay Street<br>Portmouth PM1 2AB<br>UNITED KINGDOM`: one `<br>` between parts, none at the ends.
- AC3, pass: `GET /invoices/3` (markup in the name and every address part) answers 200 with all of it escaped.
- AC4, pass: as customer 1, `GET /invoices/1` answers 200 with the address; `GET /invoices/2`, another customer's, answers 404 "Invoice not found", as the unknown `GET /invoices/999999` does.

Also checked: `GET /invoices/2/print` answers 200 and keeps the country as stored (`United Kingdom`).

Not checked visually: the screenshot command has no session, so `review-e2e-1.png` shows the sign-in page, not the invoice. The evidence above is the HTML of the responses.
