# Security review of issue-100 (heavy orders pay 15.00 shipping)

Scan performed: the diff against `main` (`git diff main...HEAD`, source, tests and docs) was read by hand for the items below.

- Injection: the new SQL in `src/orders/store.ts` (`listInvoiceTotalsOf`, `listOrderExport`, `listLines`, `listLinesOf`) uses bound parameters (`ANY($1::int[])`) or fixed text with no user input. Result: no injection found.
- Authorization and authentication: `GET /orders/:id` still calls `assertOrderOf` before it reads the invoice totals; `GET /orders` keeps the customer scope (`customerOf(account)`) before the new invoice lookup; the invoice page keeps its existing `getInvoice` and order load and adds only a pure computation (`invoiceShippingCents`). No route, role check or access rule changed. Result: no change in access.
- Secrets in code or logs: no secret, token, password or environment value is added or logged. The new code logs nothing. Result: none found.
- Dependency changes: `package.json` and the lock file are not in the diff. Result: no new dependency.
- Unsafe deserialization or command execution: none added. The invoice service request now carries a computed `shipping_cents` number, which is validated by the existing `checkSameTotals` guard on the answer. Result: none found.
- Money integrity: the printed invoice sends the shipping derived from the stored net, so a reprint matches the stored totals (checked by `checkSameTotals`). Result: no defect found.

Result: no security finding.
