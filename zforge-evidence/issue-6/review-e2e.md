# End to end review, issue-6 (PR 14)

The app was running at http://127.0.0.1:3000 (the app log shows it listening). Its database was empty when I started, so I created review data through the API: product REV-1 (price 1000, tax 2000), customer 1 (name `Smith, "Ltd"` plus a line break and `Dept`), order 1 (draft, no lines), order 2 (placed, 2 x REV-1), order 3 (placed, 2 x REV-1, invoiced as INV-2026-00001, total 3150). This review data was written to the review app's own database only.

Criterion by criterion (all app checks):

- AC1 pass: `GET /api/orders.csv` returned HTTP 200, `text/csv; charset=utf-8`, `attachment; filename="orders.csv"`.
- AC2 pass: header line `order,customer,status,created,delivery,total`. CRLF on every row is confirmed by the passing test, because the tool output does not show carriage returns.
- AC3 pass: rows for orders 3, 2, 1, newest first, one row per order, no line rows; `GET /api/orders` gives the same order.
- AC4 pass: dates `2026-12-24` and `2026-12-29`; draft order 1 has an empty delivery field.
- AC5 pass: orders 2 and 3 export `31.50` (net 2000 + shipping 750 + tax 400 = 3150 cents).
- AC6 pass: placed order 2 without an invoice has a filled total (`31.50`); draft order 1 with no lines exports `7.50`.
- AC7 pass: invoiced order 3 has invoice total 3150 cents and exports `31.50`.
- AC8 pass: the customer name with a comma, quotes and a line break is one quoted field with doubled quotes.
- AC9 pass: on the empty database the export was only the header line.
- AC10 pass: `GET /orders` contains `<a href="/api/orders.csv">Download CSV</a>`; screenshot `review-e2e-1.png` shows the link beside "New order".

Not an app check: AC11 (docs/api.md, read in the file) and AC12 (trusted test-result.json, exit code 0, and test-output.txt) were checked from the files, as recorded in findings.json.

Result: 10 passed, 0 failed.
