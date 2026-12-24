# Security review of issue-52 (order e-mail outbox)

Scan performed: yes. Read by hand the diff against origin/main (src/app.ts, src/emails/routes.ts, src/emails/store.ts, src/orders/emails.ts, src/orders/store.ts, db/migrations/004_outbox.sql, docs/api.md).

- Injection: all new SQL uses bound parameters (`$1`, `$2`, `$3`). The list query has no user input. Result: no injection found.
- Authorization and authentication: `GET /api/emails` has the same access as `GET /api/orders` (no extra check), as the spec decides. Note for the human reviewer: this endpoint returns customer e-mail addresses and the text of each e-mail. Result: consistent with the spec, not a regression of the access rules; flagged for the reviewer's attention.
- Secrets in code or logs: no secret, token or environment value added. No new logging. Result: none found.
- Dependency changes: none (no change to package.json or lock files). Result: none.
- Unsafe deserialization or command execution: none added. The body is built as plain text from stored values and returned as JSON only. No HTML is produced. Result: none found.
- Untrusted text: carrier and tracking code are staff-typed and stored as text; they appear in the e-mail body as plain text. Result: no injection path in this change, since nothing renders or sends the body yet.

Open for the reviewer: the access level of `GET /api/emails` (see authorization above).
