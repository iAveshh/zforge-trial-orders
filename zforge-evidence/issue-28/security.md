# Security review

Scan performed. Reviewed by reading `git diff origin/main...HEAD` for the return calls (`src/returns/*`, `src/app.ts`, `docs/api.md`, tests).

- Injection: scan performed. All SQL in `src/returns/store.ts` uses bound parameters (`$1`, `$2`, `ANY($1::int[])`). Input comes from `readReturn` (`src/returns/input.ts`), which checks the body shape and whole-number ids and quantities. No string is concatenated into SQL. Result: no issue.
- Authorization and authentication: scan performed. The new calls have no authentication or per-user access. This matches the spec's non-goals and the existing API, which has none for other calls. Result: accepted by the spec; anyone who can reach the API can record a return and, for `unopened`, raise product stock. This is recorded as a risk for the human reviewer, not a defect of this change.
- Secrets in code or logs: scan performed. The diff adds no secrets, tokens or environment values. The new code logs nothing. Result: no issue.
- Dependency changes: scan performed. No `package.json` or lock file change in the diff. Result: no issue.
- Unsafe deserialization and command execution: scan performed. The body is parsed by the existing JSON reader in `src/http/input.ts` with the existing 100 KB limit. No `eval`, no shell and no dynamic code. Result: no issue.
- Cross-origin writes: scan performed. The POST goes through the existing origin check (`foreign_origin`), as the other POST calls do. Result: no issue.
- Denial of service: scan performed. The `lines` array is bounded by the body size limit. The `ANY` list is at most the number of entries in that body. Result: no issue.

Result: no security defect found in this change.
