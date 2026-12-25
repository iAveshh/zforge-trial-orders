# Security review of issue-100

Scan performed: yes. Read by hand against origin/main (diff of src/, test/, docs). /security-review was not called.

- Injection: the new SQL in `listInvoiceTotalsOf` and the `listLinesOf` and `listOrderExport` joins uses bound parameters (`$1::int[]`). No string concatenation of user input. Result: no issue.
- Authorization and authentication: `GET /orders/:id` still calls `assertOrderOf` before loading anything; the invoice page is unchanged in its access checks. The order list and CSV keep the customer filter (`listOrders(pool, customerId)`) and fetch invoice totals only for the orders already listed. No new route was added. Result: no change in access.
- Secrets in code or logs: no secrets, tokens or environment values added. The new test helpers insert fixed fake invoice numbers. Result: none found.
- Dependency changes: none. package.json and package-lock.json are not in the diff. Result: none.
- Unsafe deserialization or command execution: none added. The invoice service request gains only a number field (`shipping_cents`), computed from stored data and the lines. Result: none found.
- Data integrity: stored invoices are never updated; the printed invoice still passes `checkSameTotals`. Result: no issue.

Conclusion: no security finding in this change.
