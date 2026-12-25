# End to end check, issue-101 (PR 110)

App checked at http://127.0.0.1:3000 (health: 200, database ok, invoice service ok).

## Criterion by criterion

1. Exports (totals.ts / price.ts): not an app check. Checked in code. Not exercised end to end.
2. Same results: the moved functions are unchanged; checked by the test suite (test-output.txt). Not exercised end to end.
3. Imports: not an app check. Checked by repository search. Not exercised end to end.
4. Test suite: not an app check. Trusted result in test-result.json and test-output.txt. Not exercised end to end.
5. Build: not an app check. Trusted result in test-output.txt. Not exercised end to end.
6. No visible change:
   - GET /api/orders as admin: 200, `{"orders":[]}`. PASS.
   - GET /api/orders as staff: 200, `{"orders":[]}`. PASS.
   - GET /api/orders.csv as admin: 200, text/csv, header row `order,customer,status,created,delivery,total`. PASS. No order rows, so totals were not compared.
   - GET /health: 200, database ok, invoiceService ok. PASS.
   - Screenshot of /orders (review-e2e-1.png): the browser is not signed in and shows the sign-in page, so the orders page was not seen. Not counted as a pass.

Totals in the running app were not compared, because the review database holds no orders.
