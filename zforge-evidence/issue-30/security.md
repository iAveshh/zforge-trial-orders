# Security review: returns credit note (issue-30)

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (src/returns/print.ts, src/returns/store.ts, src/returns/routes.ts, src/returns/input.ts, src/invoices/service.ts, src/invoices/store.ts, invoice-service/server.py, render.py, totals.py, db/migrations/013_return_condition.sql, test helpers). `/security-review` was not run.

## Items

- Injection (SQL): every new query takes its values as parameters (`$1`, `$2`) in `getReturn`, `piecesReturnedBefore`, `recordReturn` and `refundReturn`. Result: no injection found.
- Injection (HTML): the print route returns the page from the invoice service inside an `Html` wrapper. The customer name, product code and name reach the service as JSON; the service escapes what it prints (its own code comment says so, and the invoice-service tests cover the title and rows). Result: no injection found in the app; the app relies on the invoice service's escaping, which is existing behaviour for invoices.
- Input validation: the `:id` of the print route goes through `Number.isSafeInteger` and `MAX_ID` before any query; `condition` is limited to `unopened` or `damaged`; the invoice service checks types of `title`, `show_shipping` and `before` (booleans, floats and strings are refused, per `test_server.py`). Result: validated.
- Authorization and authentication: the diff adds one `GET` route with no access check. A search of `src/` finds no authentication layer at all; the only auth-like code is the payment card token in `src/invoices/routes.ts`. So `GET /returns/:id/print` is open to any caller who knows a return id, as the existing `GET /invoices/:id/print` and the `GET /api/orders/:id/returns` routes are. This is the app's existing design, not something this change introduces, but the credit note adds customer name and address to what such a caller can read. Result: pre-existing gap, reported for the human reviewer; not fixed here because it is outside the ticket.
- Secrets in code or logs: no secret, token, key or environment value appears in the diff. The error log lines in tests are test fixtures (`ECONNREFUSED` on random local ports). Result: none found.
- Dependency changes: no `package.json`, lockfile or Python requirements file is in the diff. Result: none.
- Unsafe deserialization and command execution: the code adds no `eval`, no shell call, no `pickle` or other object deserialization. JSON is read with the existing parsers. Result: none found.
- Outbound calls: the print route calls the invoice service at the configured URL, with the existing 5-second timeout. The URL is configuration, not user input, so there is no SSRF path from the request. Result: none found.
- Availability: each print request makes up to three database queries and one call to the invoice service, bounded by the 5-second timeout. No unbounded loop or allocation depends on request size beyond the existing body limit. Result: acceptable.

## Result

No defect introduced by this change. One pre-existing gap is reported for the human reviewer: the app has no authentication, so the new print route (like the other GET routes) exposes customer name and address to any caller who knows a return id.
