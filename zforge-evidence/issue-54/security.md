# Security review: issue-54 order e-mail resend

Scan performed: yes, by reading `git diff origin/main...HEAD` (src/emails, src/orders, db/migrations/008_resend.sql, docs/api.md, tests).

- Injection: the new SQL in `src/emails/store.ts` (`listEmailsOfOrder`, `resendEmail`) passes `id` and `orderId` as bound parameters (`$1`); no string is built from request input. The migration has fixed text only. Result: no issue.
- Cross-site requests: `src/app.ts` `isForeign` runs before every POST, so both new POST routes refuse a foreign `Origin` with 403 `foreign_origin`; a test covers the API route. Result: no issue.
- Authorization and authentication: the app has no login or per-user check on any route, including the existing order-changing POST routes. The resend route follows that same pattern and adds no new exposure beyond what the app already allows. Result: not changed by this diff; noted as an existing property of the app.
- Output escaping: the e-mail subject, recipient and status are rendered through the `html` template in `src/web/html.ts`, which escapes values. Result: no issue.
- Secrets in code or logs: no secrets, tokens or environment values added. Result: no issue.
- Dependencies: no change to `package.json` or lockfile in this diff. Result: no issue.
- Unsafe deserialization or command execution: none added. Result: no issue.
- Input handling: `:id` is parsed by the existing router rules (positive whole number); id 0 and missing ids give 404 `not_found`, covered by tests. Result: no issue.
- Data exposure: the resend response returns the e-mail's recipient and body, the same fields `GET /api/emails` already returns. Result: no new exposure.
