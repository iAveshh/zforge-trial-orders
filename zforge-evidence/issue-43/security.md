# Security review: issue-43 (transfers)

Scan performed: manual read of `git diff origin/main...HEAD` (src/transfers, src/app.ts, docs/api.md, test/transfers.test.ts).

- Injection: all SQL in `src/transfers/store.ts` uses positional parameters (`$1`, `$2`, `$3`). The IN lists are parameters, not string concatenation. Result: no injection path found.
- Authorization and authentication: the route is registered with the same router as the other `/api/` POST routes, so the existing origin check and body-size check apply. No new auth surface is added, and none is removed. Result: unchanged from the existing API model.
- Secrets in code or logs: no secrets, tokens or environment values in the diff. Error messages carry only product code, warehouse name, and quantities. Result: none found.
- Dependency changes: no `package.json` or lockfile change in the diff. Result: none.
- Unsafe deserialization or command execution: the request body goes through the existing `readWhole` helper, which enforces type and range. No `eval`, no shell, no `JSON.parse` of new input. Result: none found.
- Input bounds: ids are capped at `MAX_ID`, quantity at 1,000,000, and the destination count is capped at 1,000,000 inside the transaction. Result: bounded.
- Denial of service: the transaction holds row locks for one product's two rows only, locked in a fixed order. Result: no cycle expected; the concurrency tests pass.

Result: no security finding.
