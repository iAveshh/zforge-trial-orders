## Security review

Scope: `git diff origin/main...HEAD` for issue-43, read by hand. Scan performed.

- Injection: scan performed. SQL in `src/transfers/store.ts` uses parameterised placeholders only; the warehouse and product codes in the error message come from the database, not from request text. Result: no injection path.
- Authorization and authentication: scan performed. The new `POST /api/transfers` route is registered in the same router as the other routes, so the global `foreign_origin` check (`src/app.ts:138`) and body-size check apply. No new auth surface. Result: no change in access control.
- Secrets in code or logs: scan performed. No credentials, tokens or environment values added. Error messages name the product code, warehouse name and counts only. Result: none found.
- Dependency changes: scan performed. No change to `package.json` or lock files in the diff. Result: none.
- Unsafe deserialization or command execution: scan performed. Input is parsed by the existing `readWhole` helper with bounds; no `eval`, no shell, no dynamic code. Result: none found.
- Input bounds and integrity: scan performed. IDs 1 to `MAX_ID`, quantity 1 to 1,000,000, destination capped at 1,000,000, source checked under row lock, `quantity >= 0` database check as a second guard. Result: the stock cannot go negative or past the cap through this route.

No findings. No security issues were found in this change.
