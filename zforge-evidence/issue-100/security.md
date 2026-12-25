# Security review

scan performed. Reviewed `git diff origin/main...HEAD` by reading it; `/security-review` was not used.

- Injection: the new SQL in `src/orders/store.ts` (`listInvoiceTotalsOf`, `listLinesOf`, `listOrderExport`, `listLines`) uses bound parameters (`$1`, `ANY($1::int[])`); no string interpolation of input. Result: no issue.
- Cross-site scripting: the new Shipping rows in `src/orders/pages.ts` and `src/invoices/pages.ts` print `formatCents(...)` of a number. Result: no issue.
- Authorization and authentication: `src/orders/routes.ts` keeps `assertOrderOf` before the order and invoice reads; the invoice page keeps its existing access check. No route, role or session code changed. Result: no issue.
- Secrets in code or logs: no secret, token or environment value is added; no new logging. Result: no issue.
- Dependencies: no `package.json` or lock file changed. Result: no new dependency.
- Unsafe deserialization or command execution: none added. The invoice service request now carries a `shipping_cents` value computed by code from stored data, not from user input. Result: no issue.
- Money integrity (not a security item, noted for the reviewer): an invoice reprint sends the derived shipping and is checked by `checkSameTotals`, so a mismatch fails closed with `totals_differ`.

Result: no security findings.
