# Security review of issue-9

Scan performed: a manual review of the diff. The `/security-review` skill was not run, because this run's permission mode denied it; the checks below were done by reading the code. Scope: `git diff origin/main HEAD` for `src/orders/store.ts`, `src/orders/pages.ts`, `docs/api.md`, and the tests.

- Injection: the new SQL is `SELECT id, number FROM invoices WHERE order_id = $1` with a bound parameter. No new string-built SQL. Result: no issue.
- Output encoding (XSS): the invoice number is rendered through the `html` helper, which escapes `& < > " '`. Result: no issue.
- Authorization and authentication: the app has no user login and no per-user authorization on any route (`src/app.ts` checks only the request origin, `isForeign`, on POST). No route, guard or session code changed. The field is added to the JSON of the POST order routes (`POST /api/orders`, add-line, place, cancel, ship), which are the only JSON responses carrying `invoiceId`; the number also appears on the HTML order page `GET /orders/:id`, which has no origin check. Result: the number is now returned wherever `invoiceId` already is. Access control was reviewed only as far as the code shows it: none exists, and this gap predates the change.
- Secrets in code or logs: no secrets, tokens or environment values in the diff. No logging added. Result: none found.
- Dependency changes: none (no package or lock file changes in the diff). Result: none.
- Unsafe deserialization or command execution: none added. Result: none.
- Data exposure: the invoice number is already stored on the invoice row and shown on the invoice page; baseline: `GET /invoices/:id` already prints the full number (`src/invoices/pages.ts`, title `Invoice ${invoice.number}`) to any caller who requests its id. Ids are numeric, so anyone can reach it by requesting ids; `GET /orders/:id` is reachable the same way. This change adds the number to the order page and to the POST order JSON, so it adds places it appears and no new source. Result: acceptable for this change; the app's lack of access control is flagged for the human reviewer.

- Committed evidence files (`zforge-evidence/issue-9/`): read meta.json, network.json, baseline.json, cost.json, checkpoints.json, ticket.md, spec.md, plan.md and the test output. No tokens, passwords, keys or environment values found. network.json lists 24 refused outbound calls to three hosts (the Datadog intake host, pypi.org and files.pythonhosted.org), all in report mode; none carries a secret.

Open findings: none.
