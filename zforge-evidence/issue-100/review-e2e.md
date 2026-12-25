# End to end, round 2 (issue-100)

The app was started at http://127.0.0.1:3000 (`aiReview.e2e.ready`), but no signed-in session was available: `zforge-work/e2e/app.log` shows `wrong credentials` and `No try-out sessions: sign in is not possible in this run`. I did not guess credentials.

Requests sent to the running app:

- `GET /health`: 200, `{"status":"ok","database":"ok","invoiceService":"ok"}`. The app is up.
- `GET /api/orders` (no cookie): 401 `sign_in_required`, as expected without a session.

No signed-in page, order, invoice, CSV or print was exercised in the running app. No screenshot was taken, because every page needs a session.

Criteria verdicts rest on the trusted test run (`zforge-evidence/issue-100/test-output.txt`, exit 0, 1306 tests passed, including `test/heavy-shipping.test.ts`, which drives the real routes in process over HTTP) and on reading the code. The signed-in end to end check of AC2 to AC4 on the running app was not done.

| Criterion | Check | Result |
|---|---|---|
| 1 | Pricing boundary, `test/price.test.ts` heavy cases; `src/pricing/price.ts:37-39` | pass (by test and code) |
| 2 | Order page, list, CSV, invoice and print, `test/heavy-shipping.test.ts` heavy uninvoiced cases | pass (by test and code); running app not signed in |
| 3 | Pre-change invoice shown and printed with 750, `test/heavy-shipping.test.ts` | pass (by test and code); running app not signed in |
| 4 | Invoice shipping derived from stored net, `test/heavy-shipping.test.ts` invoice shipping cases | pass (by test and code) |
| 5 | Return refund has no shipping term, `test/returns-rules.test.ts` | pass (by test and code); running app not signed in |

Counts: 0 passed and 0 failed end to end. The running app was not exercised with a session, so no criterion was checked against it signed in.

Evidence files: none written by zforge's screenshot command in this round.
