# Security review (issue-6)

Scan performed: manual review of the branch diff against `origin/main` (`/security-review` was not run; an earlier run recorded it as denied by the permission mode).

Examined, with the result for each item:

- Injection (SQL): the new store query `listOrderExport` runs `listOrders` (its existing SQL, no parameters) and a fixed `SELECT ... FROM order_lines` with no parameters. No request input reaches SQL. Result: no injection.
- Injection (HTTP headers): the `Content-Disposition` filename is the constant `orders.csv`, set in `src/orders/routes.ts`, never from the request. Result: no header injection.
- Injection (CSV / spreadsheet formulas): customer names are written unchanged except for RFC 4180 quoting, so a leading `=`, `+`, `-` or `@` is not neutralised. This is an accepted, recorded limit (spec AC8 and Risks). Open for the human reviewer.
- Authorization and authentication: the new endpoint has no authentication, like `GET /api/orders` and the other pages (the app has no auth; checked in `src/app.ts` and `src/http/router.ts`). The export exposes every order and customer name to anyone who can reach the server. This is not a new exposure class (the JSON list already exposes the same data), but it is a bulk download. Open for the human reviewer.
- Cross-site requests: the endpoint is a GET and changes no state; the existing `Origin` check applies to POST only and is unchanged. Result: no issue.
- Secrets in code, logs or evidence: no secret, token or environment value is added. The diff adds no logging. Result: none found.
- Dependency changes: no `package.json`, lockfile or Python dependency is changed in this diff. Result: none.
- Unsafe deserialization or command execution: none added. Result: none.
- Reply handling: the new `text` reply sets `x-content-type-options: nosniff` and a fixed `content-type`. Existing `json` and `page` replies are unchanged. Result: no regression found.

Open for the human reviewer: unauthenticated bulk export of all orders and customer names; unmitigated spreadsheet formula injection in customer names.
