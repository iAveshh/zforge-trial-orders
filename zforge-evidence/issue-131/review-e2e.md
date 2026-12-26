# End to end checks

Limit of this round: `zforge-work/changed-files.txt` and `zforge-work/review/diff.patch` were both empty, so there was no list of changed lines to review. The cause was not established. The code named in the plan is in this checkout; it was read in full with its main tests and exercised below. Without a diff, this round could not check for work outside the ticket or for tests removed or weakened.

Run against the app at http://127.0.0.1:3000 with the staff and customer sessions made for the review. Data: eleven invoices of 100.00 each, 1 to 10 of customer 1 and 11 of customer 2.

- AC1: pass. `POST /api/payments` with 10000 on invoices 3, 1, 2 answered 200 with shares adding to 10000. The answer does not show the provider reference, so the single charge and the shared reference are shown by the test in `test/payments.test.ts`.
- AC2: pass. 3334/3333/3333; after a part payment, 5000 over open 4166 and 6667 gave 1923/3077.
- AC3: pass. Both lists had one entry per invoice, in ascending id.
- AC4: pass. Partly paid invoices stayed `open`; invoices 7 to 10 became `paid` when nothing was open.
- AC5: pass. 10258 against 10257 open: 409 `too_much`, no new payment on invoice 3.
- AC6: pass. Invoices 3 and 11: 409 `mixed_customers`, no new payment on either.
- AC7: pass. Repeated id and amount 0 gave 400, unknown id 404, only paid 409 `too_much`, paid with open 409 `already_paid` (6667) and `too_much` (6668). Other bad fields are covered by the tests.
- AC8: pass. `tok_declined` 409 and `tok_error` 502; both attempts listed on invoice 4, which stayed open with 0.00 paid.
- AC9: pass. Bursts of 80 and 60 requests gave only 200 and 409; invoices 5 to 10 read back at exactly 100.00 paid of 100.00.
- AC10: pass. `POST /api/invoices/1/pay` charged 2243, the open amount, and marked the invoice `paid`.
- AC11: pass. Staff page: Paid 77.57, Open 22.43, button `Pay 22.43`. Customer page: both amounts and no pay form. Checked in the returned HTML.
- AC12: pass. Customer session 403 `not_allowed`, no session 401 `sign_in_required`.

The screenshot command sends no session, so `review-e2e-1.png` (taken of `/invoices/2`) does not show the invoice page. Its layout was not checked visually.
