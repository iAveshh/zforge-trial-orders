# End to end

Signed in as the review admin, on the app at http://127.0.0.1:3000. Log lines were read in `zforge-work/e2e/app.log`. No screenshots: the pages need a session, which the screenshot command cannot send, so they were read with `review http`.

1. Pass. `tok_declined` through `POST /api/invoices/1/pay` and the form `POST /invoices/1/pay`: 409 each, one `payment failed` line each.
2. Pass. `tok_error` through the same two routes: 502 each, one line each with `status=error`.
3. Not exercised. The stand-in provider never throws; shown by the automated tests.
4. Pass for what the app shows. The lines hold `invoice=INV-2026-00001 order=3 customer=1 amountCents=3750`, the status and a reference, matching the invoice. The app does not show the recorded reference; the automated test compares it.
5. Pass. `tok_ok` through `POST /api/invoices/2/pay`: 200, no `payment failed` line.
6. Pass. All 64 lines hold only ids, amount, status and reference; no card token in the log.
7. Pass. Responses are as `docs/api.md` describes, and `GET /invoices/1` lists the four attempts.

Load: 60 declined payments at once on invoices 1 and 3: all 409, 60 new lines, 40 attempts listed on invoice 3.
