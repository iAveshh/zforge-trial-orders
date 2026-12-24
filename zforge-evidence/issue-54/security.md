# Security review: order e-mails resend (issue-54)

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (src/emails, src/orders, src/web/html.ts, src/app.ts, db/migrations/008_resend.sql, docs/api.md, tests). No `/security-review` call.

- Injection (SQL): all new queries (`listEmailsOfOrder`, `resendEmail`, the existence read) use bound parameters ($1). The migration is static SQL with no input. Result: no issue.
- Injection (HTML/XSS): the e-mail subject, recipient and status are interpolated through the `html` template, which escapes every value unless it is already `Html`. The resend form action is built from the numeric id. Result: no issue.
- Access control: the office app has no per-user login in this repository; the new routes follow the same access rules as the other order and e-mail routes. Result: unchanged.
- CSRF / origin: `src/app.ts` rejects every POST whose Origin is foreign (`foreign_origin`) before the route runs. The new POST routes (API and form) are covered by this check. Test: "refuses a request from another site with foreign_origin and changes nothing". Result: no issue.
- Input handling: `:id` goes through the existing id parser (positive whole number, at most 10 digits); test "answers 404 not_found for an id of 0". Result: no issue.
- Secrets in code or logs: no secrets, tokens or environment values added. Result: no issue.
- Dependencies: no package.json or lockfile change in the diff. Result: no issue.
- Unsafe deserialization or command execution: none added. Result: no issue.
- Data exposure: the resend returns the e-mail (subject, body, recipient) to the caller, the same fields `GET /api/emails` already returns. Result: no new exposure.

Findings: none.
