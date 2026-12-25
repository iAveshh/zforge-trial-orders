# End to end check, issue-99 (PR 112), round 4

App: http://127.0.0.1:3000 (ready). Requests sent with the review commands, signed in as the admin try-out account from the app log. Test data created through the API: one customer, three products (free 100.00, 99.99 and taxed 100.00 at 20%), orders 1 to 4, invoices 1 and 2, a payment, a shipment, a return and its refund.

Criterion by criterion:

- AC1 (100.00 goods ship free): pass. GET /orders/1 Shipping 0.00, Total 100.00; GET /orders/3 Shipping 0.00, Net 100.00, Tax 20.00, Total 120.00; invoice 1 shippingCents 0, totalCents 12000.
- AC2 (under 100.00 pays 7.50): pass. GET /orders/2 Shipping 7.50, Total 107.49; invoice 2 shippingCents 750, totalCents 10749.
- AC3 (draft crosses 100.00): pass for adding a line. Draft order 4 (99.99 line, then a 100.00 line) GET /orders/4 Shipping 0.00, Total 199.99. Removing a line is not a route of the app; covered by the trusted test in test-output.txt (free-shipping, passed), not by a request.
- AC4 (order without invoice; list and CSV): pass. GET /orders/1 Total 100.00; GET /orders?sort=total shows 199.99 for #4 and 100.00 for #1; GET /api/orders.csv shows 199.99 and 100.00.
- AC5 (invoice page and printable invoice): pass. GET /invoices/1 and /invoices/1/print Shipping 0.00; GET /invoices/2 and /invoices/2/print Shipping 7.50. Screenshot: review-e2e-2.png (printable invoice 1).
- AC6 (invoice made before the change): not exercised in the app (the app cannot make one). Checked by code and the trusted test results only; not counted here.
- AC7 (invoice stores its shipping): pass. Invoice 1 shippingCents 0, totalCents 12000; invoice 2 shippingCents 750, totalCents 10749.
- AC8 (payment is the invoice total): pass. Invoice 1 page "Pay 120.00"; POST /api/invoices/1/pay with tok_ok gave amountCents 12000, status succeeded.
- AC9 (no tax on shipping, refund without shipping, returns print unchanged): pass. Return 1 of order 3 refundCents 12000; refund set refundedAt; GET /returns/1/print shows Net 100.00, Tax 20.00, Total 120.00, no Shipping row.
- AC10 (README and API docs): not exercised in the app; checked by reading README.md line 10 and docs/api.md:231 and :237, and by the trusted docs test. Not counted here.
- AC11 (invoiced order shows its saved shipping): pass for the invoiced orders that exist. GET /orders/3 Total 120.00 equals invoice 1; GET /orders/2 Shipping 7.50, Total 107.49 equals invoice 2; the list and the CSV show the same totals. The pre-change 7.50 on goods of 100.00 or more is checked by the trusted tests, not by a request. Screenshot: review-e2e-1.png (order 1 page).

Counts: 8 passed, 0 failed (AC1, AC2, AC3, AC4, AC5, AC7, AC8, AC9).
