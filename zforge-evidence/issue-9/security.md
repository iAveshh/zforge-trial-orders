# Security review of issue-9

Scan performed: yes. What was examined:

- Read by hand: the change in `git diff origin/main...HEAD` for the code, tests and docs (`src/`, `docs/`, `test/`).
- Searched with grep, not read in full: the text evidence files under `zforge-evidence/issue-9/`, for token, secret, password, api key, bearer, database URL, private key and `ZFORGE_DB_` values. The only hits were key names such as `tokens` in `cost.json`, log lines in `test-output.txt`, and the word "secret" in this file. `baseline.json` was read in full and holds only test log text.
- Not scanned: the PNG files `review-e2e-1.png` and `review-e2e-2.png`.
- `/security-review` was not run.

Items:

- Injection: the new SQL `SELECT id, number FROM invoices WHERE order_id = $1` uses a bound parameter. Result: no injection.
- Output escaping: the invoice number is rendered with `html` in `src/orders/pages.ts`. The helper in `src/web/html.ts` escapes `& < > " '`. Result: no XSS.
- Authorization and authentication: no route, guard or session code changed. The order JSON already returned for these routes; only the added field is new. Result: no change in access.
- Secrets: no secret, token or environment value is added in code, tests, docs, logs or evidence text. Result: none found.
- Dependencies: no change to `package.json` or lock files in the diff. Result: none.
- Unsafe deserialization or command execution: none added. Result: none found.
- Data exposure: `invoiceNumber` is the same number already shown on the invoice page, to the same callers that already receive `invoiceId`. Result: no new exposure.

Result: no security findings.
