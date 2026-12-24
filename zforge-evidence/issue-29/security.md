# Security review: issue-29 (returns: pay the money back)

Scan performed: yes. Reviewed by reading `git diff origin/main...HEAD` (src, db, docs, README, tests) by hand.

- Injection: every new query in `src/returns/store.ts` (`refundReturn`, and the changed `listReturns` select) uses bound parameters (`$1`, `$2`, `$3`, `$4`). The migration is static SQL. Result: no injection path.
- Authorization and authentication: `POST /api/returns/:id/refund` follows the same access model as the other `/api/` routes (origin check, id parsing, no user auth in this app). It takes no body, so client input is limited to the numeric id. Result: consistent with existing routes; no new exposure beyond them.
- Money integrity: the refund amount is computed server-side from stored return lines under the row lock, not taken from the request. Double refund is prevented by `FOR UPDATE` and the `refunded_at` check after the lock. Result: no client-controlled amount.
- Secrets in code or logs: no secrets, tokens or environment values added. The provider stand-in returns a generated reference only. Error messages (`refund_failed`, `refund_declined`) do not include provider detail. Result: none found.
- Dependency changes: none. No `package.json` or lockfile change in the diff. Result: none.
- Unsafe deserialization or command execution: none added. No `eval`, no shell calls, no new parsing of untrusted input. Result: none found.
- Error handling and information disclosure: a malformed or unknown id answers `not_found`, the same as other routes. Result: no extra information leaked.

Findings: none blocking.
