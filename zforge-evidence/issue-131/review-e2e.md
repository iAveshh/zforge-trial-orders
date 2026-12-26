# End to end checks

Run against the app at http://127.0.0.1:3000 with the staff and customer sessions made for the review. Data: eleven invoices of 100.00 each, 1 to 10 of customer 1 and 11 of customer 2.

- AC1: pass. `POST /api/payments` with 10000 on invoices 3, 1, 2 answered 200 with shares adding to 10000. The answer does not show the provider reference, so the single charge and the shared reference are shown by the test in `test/payments.test.ts`.
- AC2: pass. 3334/3333/3333, then 5000 over open 6666 and 6667 gave 2500/2500.
- AC3: pass. Both lists had one entry per invoice, in ascending id.
- AC4: pass. Invoice 4 became `paid` when paid in full; partly paid invoices stayed `open`.
- AC5: pass. 8334 against 8333 open: 409 `too_much`, no new payment on invoice 1.
- AC6: pass. Invoices 1 and 11: 409 `mixed_customers`, no new payment on either.
- AC7: pass. Repeated id 400, unknown id 404, only paid 409 `too_much`, paid with open 409 `already_paid` (10000) and `too_much` (10001). Other bad fields are covered by the tests.
- AC8: pass. `tok_declined` 409 and `tok_error` 502; both attempts listed on invoice 5, which stayed open with 0.00 paid.
- AC9: pass. Bursts of 80 and 45 requests gave only 200 and 409; invoices 5 to 10 read back at exactly 100.00 paid of 100.00.
- AC10: pass. `POST /api/invoices/1/pay` charged 4166, the open amount, and marked the invoice `paid`.
- AC11: pass. Staff page: Paid 58.34, Open 41.66, button `Pay 41.66`. Customer page: both amounts and no pay form. Checked in the returned HTML.
- AC12: pass. Customer session 403 `not_allowed`, no session 401 `sign_in_required`.

`review-e2e-1.png` shows only the sign-in page, because the screenshot command sends no session. The layout of the invoice page was therefore not checked visually.
