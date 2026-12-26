# End to end checks, issue-139

Setup: with the review admin session, one extra customer was created and 60 draft orders were sent with `review burst` (30 for each of two customers; all 201). The burst was used to create data, not as a load test.

1. Pass: `GET /orders` as admin and customer, and `GET /orders?page=2` as staff, each show one "Download CSV" link to `/api/orders.csv`.
2. Pass: that link has class `button`, and the page's stylesheet has an `a.button` rule with border, padding and background. Checked in the HTML only.
3. Pass: the customer's `GET /orders` has one `<form>` and one `<button>`, those of the search.
4. Pass: `GET /api/orders.csv` has the header and all 60 orders, also with `?page=2`, `?status=placed` and `?customer=zzz`.
5. Pass: the customer's file has its 30 orders and none of the other customer's 30.
6. Pass: `content-type: text/csv; charset=utf-8` and `content-disposition: attachment; filename="orders.csv"`.
7. Pass live as far as text output shows: the body starts with `order,`. Printed text cannot rule out a byte order mark, so the proof is the raw-bytes test in `test/orders-csv.test.ts`, which passed in zforge's run.

Not checked: how the button looks when rendered. The screenshot command has no session, so `review-e2e-1.png` shows the sign-in page instead of the orders page. Opening the file in Excel was not tried either.
