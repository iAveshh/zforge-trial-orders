# Security review of issue-6 (orders CSV export)

Scan performed: yes, a manual review. `/security-review` was not available in this run (its permission was denied), so the review is by grep and reading, not by that skill.

Files examined: the nine files in `zforge-work/changed-files.txt` (docs/api.md, src/app.ts, src/http/router.ts, src/orders/csv.ts, src/orders/pages.ts, src/orders/routes.ts, src/orders/store.ts, test/orders-csv.test.ts, test/orders.test.ts). Pattern scan (case-insensitive: secret, password, token, api key, bearer, child_process, exec(, spawn, eval(, new Function, deserial, authorization, cookie) on those files: one match, `docs/api.md:78`, the payment card token in the existing invoice-payment docs, not added by this change. Nothing else matched. `src/app.ts` was read in full: the dispatch checks only `Origin` on POST (`isForeign`) and has no authentication or authorization check for any route.

- Injection (SQL): the new export query is a constant string with no request values in it. The summary query is the one `listOrders` already runs. Result: no SQL injection.
- Injection (CSV or spreadsheet formula): customer names are free text and are written unchanged when they start with `=`, `+`, `-` or `@`. Result: not addressed, accepted as a known limit by the spec (see review.md, item 2). Open for the human reviewer.
- Injection (HTTP headers): the `Content-Disposition` filename comes from code (`orders.csv`), never from a request. `x-content-type-options: nosniff` is set. Result: no header injection.
- Authorization and authentication: confirmed by reading `src/app.ts`: no route requires authentication. The export returns the customer name, which `GET /api/orders` already returns from the same summary query. Result: the endpoint adds no new access. The missing authentication is the existing, accepted assumption in the spec (one bookkeeper, no auth added), not a new exposure.
- Secrets in code, tests or logs: pattern scan found none in the changed files. The new test file has no credentials. Result: nothing found.
- Dependencies: no package or lock file changed in this diff. Result: no new dependency.
- Unsafe deserialization or command execution: pattern scan found none; the new code calls no process or eval API. Result: nothing found.

Result: no defect that blocks review. One item is open for the human reviewer: the spreadsheet formula limit.
