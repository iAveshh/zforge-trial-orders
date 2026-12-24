# Security review: export orders as CSV (issue-6)

Scan performed. Manual review: the `/security-review` skill was denied by the permission mode of this run (Skill permission refused) and was not retried. The denial message allows doing the same work with other tools, so this review was done by reading the code and diff with the file tools. The review read the branch diff against `main` (new route `GET /api/orders.csv`, `listOrderExport`, `src/orders/csv.ts`, the text reply kind in `src/app.ts` and `src/http/router.ts`, the page link, docs). Evidence folder and draft files were excluded.

- Injection (SQL): the two queries in `listOrderExport` (via `listOrders` and `SELECT ... FROM order_lines`) are constant strings with no request input. Result: no injection.
- Injection (CSV / spreadsheet formula): customer names and other text are written unchanged, except RFC 4180 quoting. A leading `=`, `+`, `-` or `@` is not neutralised. This is a known limit recorded in spec.md at the requester's revision, and AC8 requires it. Result: not mitigated by design; open for the human reviewer.
- Injection (HTTP headers): the `Content-Disposition` filename is a constant in the route (`orders.csv`), never taken from the request. Result: no header injection.
- Authorization and authentication: the route has no auth check. Checked against the code: `src/app.ts` lines 59-77 dispatch every request to a route with no authentication step; `src/http/router.ts` `findRoute` (lines 28-45) only matches method and path; a search of `src/` for auth, session, cookie, token, password and authorization finds nothing apart from the card token of the payment call (`src/payments/provider.ts`). The only request check is the `Origin` comparison on POST (`src/app.ts` lines 21-25 and 66), which guards against cross-site browser requests and is not authentication. So no route in the app, including the existing `GET /api/orders`, requires a login. The export exposes all orders, customer names and totals to anyone who can reach the server. Result: consistent with the existing app, not a regression in this change; open for the human reviewer, because this is a new bulk read of customer data.
- Secrets in code or logs: no secrets, tokens or environment values in the diff. No new logging. Result: none found.
- Dependency changes: none. `package.json` and the lock file are not in the diff. Result: none.
- Unsafe deserialization: none. The export only writes text; no input is parsed. Result: none.
- Command execution: none in the change. Result: none.
- Response hardening: the text reply sets `x-content-type-options: nosniff` and `content-type: text/csv; charset=utf-8`, so browsers download the file rather than render it. Result: adequate.
- Data exposure: the export is a bulk read of order data in one GET request and includes draft and cancelled orders (spec.md, Assumptions). Result: as specified; no secrets are exposed.

Findings: no defect in the code. Two items are open for the human reviewer: the missing authentication on the export (matches the app today) and the unmitigated spreadsheet formula injection (accepted by the spec).
