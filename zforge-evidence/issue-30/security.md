# Security review: returns credit note (issue-30)

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (src/returns/print.ts, src/returns/store.ts, src/returns/routes.ts, src/returns/input.ts, src/invoices/service.ts, src/invoices/store.ts, src/web/layout.ts, src/app.ts, invoice-service/server.py, render.py, totals.py, db/migrations/013_return_condition.sql, test helpers). `/security-review` was not run.

## Items

- Injection (SQL): every new or changed query passes values as parameters (`$1`, `$2`): `getReturn`, `piecesReturnedBefore`, `recordReturn`, `refundReturn`, `listReturns`. Result: no injection found.
- Injection (HTML): the print route wraps the invoice service's page in `Html`. Customer name, product code and name reach the service as JSON; the service escapes what it prints (its code says so, and the invoice-service tests cover the title and rows). The error page puts `code` into `data-code`; codes are fixed constants from `AppError`. Result: no injection found in the app. The app relies on the invoice service's escaping, which is existing behaviour for invoices.
- Input validation: the `:id` of the print route passes `Number.isSafeInteger` and `MAX_ID` before any query; `condition` is limited to `unopened` or `damaged`; the invoice service checks the types of `title`, `show_shipping` and `before`, and refuses a negative `before`. Result: validated.
- Authorization and authentication: the diff adds one `GET` route with no access check. The app has no authentication layer; the existing `GET /invoices/:id/print` and `GET /api/orders/:id/returns` work the same way. So `GET /returns/:id/print` is open to any caller who knows a return id, and the credit note adds the customer's name and address to what such a caller can read. Result: pre-existing design gap, not introduced here; reported for the human reviewer, not fixed (outside the ticket).
- Secrets in code or logs: no secret, token, key or environment value appears in the diff. The stderr lines in the test output are test fixtures (`ECONNREFUSED` on local ports). Result: none found.
- Dependency changes: no `package.json`, lockfile or Python requirements file is in the diff. Result: none.
- Unsafe deserialization and command execution: no `eval`, shell call, `pickle` or object deserialization is added. JSON is read with the existing parsers. Result: none found.
- Outbound calls: the print route calls the invoice service at the configured URL with the existing 5-second timeout. The URL is configuration, not request input, so there is no SSRF path from the request. Result: none found.
- Availability: a print request makes up to three database queries and one call to the invoice service, bounded by the timeout. No loop or allocation depends on request size beyond the existing body limit. Result: acceptable.

## Result

No defect introduced by this change. One pre-existing gap is reported for the human reviewer: the app has no authentication, so the new print route (like the other GET routes) exposes customer name and address to any caller who knows a return id.
