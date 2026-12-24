# Security review: issue-29 (returns: pay the money back)

Scan performed: yes. Read by hand from `git diff origin/main...HEAD` (src, db, docs, README, tests) for this change. No command was run to scan, and `/security-review` was not called.

## Items examined

- Injection: every new SQL statement in `src/returns/store.ts` (`refundReturn`, the changed `listReturns`) uses bound parameters (`$1`, `$2`, `$3`, `$4`). The migration is a fixed DDL string with no input. Result: no injection.
- Authorization and authentication: the app has no per-user authentication, as before this change. The new `POST /api/returns/:id/refund` is covered by the same Origin check (`isForeign` in `src/app.ts`) as every other POST. The refund itself is gated by the paid-invoice rule and the single-refund rule. Result: no new gap in this change; the absence of app-wide authentication predates it and is not changed here.
- Input handling: the `:id` is parsed by the router as a positive whole number; malformed ids answer `not_found` (test "answers 404 not_found for an unknown return and for a malformed id (AC5)"). The POST takes no body, so no body fields reach the refund. The amount is computed server-side from stored lines, not from client input. Result: no issue.
- Secrets in code or logs: the diff adds no token, key, password or environment value. The provider stand-in returns a generated `ref_<uuid>` reference, which is stored in `refund_reference` and not returned by the API. No new logging was added. Result: no issue.
- Dependency changes: `package.json` and `package-lock.json` are unchanged in the diff. Result: none.
- Unsafe deserialization: the only parsing is the existing JSON reader, unchanged. Result: none.
- Command execution and file access: none added. Result: none.
- Race conditions on money: the return row is locked with `FOR UPDATE`, then the order; `refunded_at` is checked after the lock; the concurrency test (AC8) refunds once. Result: no double refund found.
- Outbound network calls: `refund` in `src/payments/provider.ts` makes no network call. Result: none.

Findings: none. Nothing is open from this review.
