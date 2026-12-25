# End to end review, issue-92 (PR 124)

The app at http://127.0.0.1:3000 was up (GET /health: 200, database and invoice service ok). The review database had no orders, so I created a product, four orders for the review customer and moved them through their states with the API, signed in as the staff review account. The live dates are placement +5 days (2026-12-30), so no order could be given a past delivery date through the app.

## Criterion by criterion

- AC1 (placed, past delivery date shows Overdue): not reachable live, because no API sets a past delivery date. Checked by the trusted HTTP test 'marks a placed order whose delivery date is in the past' (pass). Live: not exercised.
- AC2 (placed, delivery today or later, no Overdue): pass. GET /orders as staff, order #2 placed, delivery 2026-12-30, no mark.
- AC3 (draft never marked): pass. GET /orders as staff, order #1 draft, no mark.
- AC4 (shipped never marked): pass. Order #3 shipped via POST /api/orders/3/ship, no mark.
- AC5 (cancelled never marked): pass for the live case. Order #4 cancelled via POST /api/orders/4/cancel, delivery 2026-12-30 (not past), no mark. The past-date case rests on the trusted test.
- AC6 (same mark on staff and customer lists): pass. GET /orders as the customer review account returned the same four rows as the staff list.
- AC7 (order page, customer-detail table and CSV unchanged): pass. GET /orders/2, GET /customers/1 and GET /api/orders.csv contain no 'Overdue'.
- AC8 (existing tests and build pass): pass, from the trusted run (test-result.json exitCode 0; test-output.txt 1409 tests passed; build exit 0).

## Evidence files

- zforge-work/e2e/review-e2e-1.png: a screenshot of /orders saved without a session. It shows the sign-in page, so it is not evidence for any criterion. The screenshot command sends no cookie.

## Not exercised

- AC1 live (see above).
- The customer account has no orders of its own, so the customer list checks used the orders created for the review customer.
