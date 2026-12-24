scan performed

`/security-review` was not run: the Skill call was denied ("don't ask" mode). The review below is manual. What was read in this stage: `git diff origin/main...HEAD` (including the fix commits `41d5811` and `3dc6ff4`, which change only tests, one query read in `getOrder`, and a doc sentence); `src/app.ts` and `src/web/html.ts` in full; `src/invoices/routes.ts` in full (the `GET /invoices/:id` handler, lines 33-41); `src/orders/routes.ts` lines 30-89 (the `action` helper, the order JSON routes and `GET /orders/:id`); `src/orders/store.ts` and `src/customers/routes.ts` by grep (`listOrders`, `listOrderExport`, `listOrdersOfCustomer`, `getOrder`, and the customer page's use of `listOrdersOfCustomer`).

- Injection (SQL): the query `SELECT id, number FROM invoices WHERE order_id = $1` uses a bound parameter, like the existing query. Result: no injection.
- Injection (HTML/XSS): the number is interpolated in the `html` tagged template. `src/web/html.ts` escapes `& < > " '` in every value that is not already `Html`, and renders `null`, `undefined` and `false` as empty. The number is rendered only when `invoiceId` is not null. Result: escaped.
- Authorization and authentication: `src/app.ts` has no login and no per-user authorization on any route. Its only request check, `isForeign`, refuses a POST whose Origin header names another host; a POST with no Origin header is allowed, and GET requests are not checked.
- Where the number is returned: `invoiceNumber` is set only in `getOrder`, which returns the `Order` type. `Order` is returned by the POST order actions (create, add-line, place, cancel and ship, in `src/orders/routes.ts`) and by the order page `GET /orders/:id`. The order list (`GET /api/orders`, `GET /orders`), the CSV export (`GET /api/orders.csv`) and the customer page (`listOrdersOfCustomer`, used only at `src/customers/routes.ts:111`) use `OrderSummary`, which does not carry the number.
- The invoice page: `GET /invoices/:id` loads the invoice by its numeric id and renders it with no login check (`src/invoices/routes.ts:33-41`). The invoice page already showed the invoice number before this change; the existing test checks `INV-<year>-` on that page. This change adds no new route and does not change who can reach any route.
- Secrets: no secret, token or environment value appears in the diff or in the evidence.
- Dependencies: `package.json` and the lock file are unchanged. No new package.
- Unsafe deserialization or command execution: none added.
- Logging: no new log line.

Result: no security issue introduced by this change. Pre-existing gap, not caused by this change: the app has no authentication or per-user authorization, so any caller can read orders and invoices by numeric id.
