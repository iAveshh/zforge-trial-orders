# End to end checks, issue-99 (PR #112)

The app ran at http://127.0.0.1:3000 on an empty database. Requests went through `review http` with the admin session from the app log. The customer and staff sessions were not used.

Checks (api only; the browser could not sign in, see below):

- AC1 (boundary, light goods): order 1, FS-A at 100.00 with 20% tax, invoiced: shippingCents 0, total 120.00 (`POST /api/orders/1/invoice`). Pass.
- AC1 (heavy goods, 30,001 g, 100.00 net): order 3, Shipping 15.00, Total 115.00 (`GET /orders/3`). Not a pass against the literal wording of the criterion; recorded as decision d-4, so the criterion is unverified. Not counted as failed.
- AC2: order 4, FS-B at 99.99: Shipping 7.50, Total 107.49 (`GET /orders/4`). Pass.
- AC3: draft order 2, a second FS-B line added: Shipping 7.50 to 0.00, Net 199.98 (`GET /orders/2`). Pass for adding. The app has no remove-line endpoint; removal is covered by the test named in the criteria list.
- AC4: order 4 and order 2, page, list and CSV totals match (`GET /orders/4`, `GET /orders?sort=total`, `GET /api/orders.csv`). Pass.
- AC5: invoice 1 page and printable invoice show Shipping 0.00 (`GET /invoices/1`, `GET /invoices/1/print`). Pass for 0.00. The printed 7.50 case is covered by tests only.
- AC7: invoice 1 stores shippingCents 0, netCents 10000, taxCents 2000, totalCents 12000. Pass.
- AC8: payment of invoice 1 (`POST /api/invoices/1/pay`, tok_ok): amountCents 12000, succeeded. Pass.
- AC9: return of order 1 (`POST /api/orders/1/returns`): refundCents 12000; returns print (`GET /returns/1/print`) shows no Shipping row. Pass, with the limit that order 1 had no shipping.
- AC11 (invoiced order, stored 0): order 1 page Shipping 0.00, Total 120.00; list 120.00; CSV 120.00. The pre-change 7.50 case cannot be produced on this database. Unverified.
- AC6: no invoice made before the change exists here, and the app cannot make one. Unverified (test-only coverage).

Screenshot: `review-e2e-1.png` (invoice page) shows the sign-in page. The review browser has no session, and `review screenshot` takes no Cookie header, so the screenshot is not evidence. Browser checks of signed-in pages were not possible.

Records: 0 failed, 8 passed, plus the unverified criteria above (1, 6 and 11).
