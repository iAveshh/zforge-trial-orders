# Security review of issue-100 (heavy orders pay 15.00 shipping)

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (src and tests). `/security-review` was not called.

Items examined:

- Injection: the new SQL (`listInvoiceTotalsOf`, the `products` join in `listLines`, `listLinesOf` and `listOrderExport`) uses bound parameters (`$1::int[]`) and fixed column names. No string concatenation of input. Result: no issue.
- Authorization and authentication: `GET /orders/:id` still calls `assertOrderOf` before loading; the list still loads only `listOrders(pool, customerOf(account))` and fetches invoice totals only for those orders; the invoice page route is unchanged in its access checks. The new `shipping` parameter is server-derived, not taken from a request. Result: no change in access.
- Secrets in code or logs: no secrets, tokens or environment values added. No new logging. Result: no issue.
- Dependency changes: `package.json` and lockfiles are not in the diff. Result: none.
- Unsafe deserialization or command execution: none added; the invoice service receives `shipping_cents` as a number computed on the server. Result: none.
- Money integrity (not a security class but checked): `checkSameTotals` still guards the printed invoice against the service; invoices made before the change are read back from their stored net and sent unchanged. Result: no issue.

Conclusion: no security finding in this change.
