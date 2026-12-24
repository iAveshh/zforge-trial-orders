# Security review: show the invoice number on the order page (issue-9)

scan performed

Manual review of `git diff main...HEAD` (`src/orders/store.ts`, `src/orders/pages.ts`, `docs/api.md`, `test/`) and of the routes that carry the number: `src/orders/routes.ts`, `src/invoices/routes.ts`, `src/app.ts`, `src/web/html.ts`. The `/security-review` skill was invoked in this stage and denied by the run's permission mode ("don't ask" mode), so it did not run; the review was done by hand, from the diff and the source files it touches. This manual review is the security review for this run.

- Injection (SQL): the new query `SELECT id, number FROM invoices WHERE order_id = $1` uses a bound parameter, like the existing query. Result: no injection.
- Injection (HTML/XSS): the number is interpolated in the `html` tagged template. `src/web/html.ts` escapes every value that is not already `Html` (`& < > " '`), and `null` renders as an empty string. The number is rendered only when `invoiceId` is not null. Result: escaped.
- Authorization and authentication: `src/app.ts` has no login and no per-user authorization check on any route. The only request check is `isForeign` (`src/app.ts`), which refuses a POST whose Origin header names another host; a POST with no Origin header is allowed, and GET requests are not checked. The number is returned by the same routes as `invoiceId`: the order JSON (`src/orders/routes.ts`) and the order page `GET /orders/:id`. The invoice page `GET /invoices/:id` already showed the invoice number to any caller who knows the numeric id. This change adds no new data source, no new route and does not change who can reach any route. Result: no new exposure beyond the existing lack of access control, which predates this change.
- Secrets: no secret, token or environment value appears in the diff or in the evidence written in this stage.
- Dependencies: `package.json` and the lock file are unchanged. No new package.
- Unsafe deserialization or command execution: none added in the diff.
- Logging: no new log line.

Result: no security issue introduced by this change. Pre-existing gap, not caused by this change: the app has no authentication or per-user authorization, so any caller can read orders and invoices by numeric id.
