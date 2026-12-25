# Review of issue-103 (request log)

Reviewed the diff against `main` by reading `git diff main...HEAD` (src/app.ts, src/http/request-log.ts, package.json, package-lock.json, test/helpers/app.ts, test/request-log.test.ts, test/request-logging.test.ts) against spec.md.

## Spec compliance

- AC1 (one line per answered request, method, path without query, status, whole-millisecond duration): met. The line is written once on the response `close` event in `src/app.ts`; `formatRequestLine` rounds `ms` with `Math.round`.
- AC2 (no line for GET /health): met. The `close` handler returns early for `GET` and `/health`.
- AC3 (no query string, body, header, cookie, session or unmatched text): met. The line has only the four fields; the router's `:id` rule keeps matched paths free of text.
- AC4 (error responses logged once with their status): met. Logging is on `close`, so every response path writes one line.
- AC5 (client abandons the request, one line): met. The `close` event also fires on abort.
- AC6 (refused requests logged once with the matched path or `(unmatched)`): met. `findRoute` now runs before the origin, body and session checks, and its result decides the logged path.
- AC7 (pino pinned with no `^` or `~`, lock file matches, tests cover AC1 to AC6): met for the pin and the lock (`pino` 10.4.0 in package.json and in the root entry of package-lock.json). The Node `>=22` compatibility statement is not verified here; see pr.md.

## Correctness and code quality

- The `findRoute` move is a pure lookup, so routing and refusals are unchanged. The test output shows all 86 files and 1316 tests passing.
- The test helper passes a silent logger ahead of the caller's options, so a test-supplied logger wins.
- No dead code found. No unrelated changes found in the diff.

## Findings

No findings to fix. No open findings.
