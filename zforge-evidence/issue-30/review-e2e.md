# End to end: issue-30 (PR 71)

The app at http://127.0.0.1:3000 answered throughout. Data was created through the API for this run: product 1 (REV-1 Bolt, 643, 20%), customer 1, orders 1 and 2 (shipped), invoice 1 (order 1), returns 1 to 3.

## Criterion by criterion

- AC1 pass: GET /returns/1/print gave 200 text/html, title and h1 "Credit note". Evidence: review-e2e-1.png.
- AC2 pass: the page shows Harbour Hardware, 1 Quay Street, the row REV-1 Bolt 1 | 6.43 | 20.00% | 1.29 | 6.43 and Total 7.72, equal to the POST answer refundCents 772. Evidence: review-e2e-1.png (a second capture of return 1 was taken as review-e2e-2.png by mistake; it is the same page).
- AC3 partly: the request to the invoice service is not visible from here. Read in print.ts and checked by test 'sends the service a credit note'.
- AC4 pass: /returns/1/print has no Shipping row; GET /invoices/1/print keeps its Shipping row (7.50), Net 20.36, Total 22.93.
- AC5 pass: return 1 refundCents 772 and page total 7.72; return 2 refundCents 771 and page total 7.71 with row tax 1.28.
- AC6 pass: return 3 names line 2 as 1 and 2 pieces. One row, quantity 3, tax 3.86, net 19.29, total 23.15 = refundCents 2315. Evidence: review-e2e-3.png.
- AC7 not exercised live: a mismatch cannot be forced from here. Checked by test and by reading the code. The code totals_differ is missing from the answer: fail, see f-1.
- AC8 not exercised live: the invoice service cannot be stopped from here. Checked by the passing tests. The code invoice_service_unavailable is missing from the answer: fail, see f-2.
- AC9 fail: GET /returns/abc/print and GET /returns/999999/print gave 404 text/html "Return not found" with no not_found code. See f-3.
- AC10 pass: a body with state gave 400 invalid_input "Condition must be unopened or damaged"; condition lost gave the same; condition damaged gave 201 with condition.
- AC11 partly: GET /api/orders/1/returns shows condition and no state. POST /api/returns/1/refund gave 409 not_paid (invoice unpaid), so the refund answer was not seen live; the refund test asserts condition.
- AC12 pass: the API reads and returns the condition column (migration test passed in the trusted run).
- AC13 pass: product 1 stock stayed 18 across the prints; orders 1 and 2 stayed shipped.
- AC14 pass: return 1 has refundedAt null; its credit note printed 200.
- AC15 not exercised live: checked by reading server.py and by the tests.
- AC16 pass: docs/api.md uses condition, describes the print route and lists it in the error table; no "state" in docs/api.md.
- Decision f-4 (not a criterion): GET /returns/1/print answered 200 with customer name and address and no credentials. Recorded for a person to decide.

## Screenshots

- review-e2e-1.png: credit note of return 1.
- review-e2e-2.png: the same page of return 1, captured again by mistake.
- review-e2e-3.png: credit note of return 3 (the line named twice).

## Totals

Passed: 8 (AC1, AC2, AC4, AC5, AC6, AC10, AC13, AC14). Failed: 1 (AC9). AC3, AC7, AC8, AC11, AC12, AC15 and AC16 are checked by code or test, not by the app alone; AC7, AC8 and AC9 fail on the missing error codes.
