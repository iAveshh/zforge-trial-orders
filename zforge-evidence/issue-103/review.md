# Review of issue-103 (request log), verify stage

Reviewed `git diff main...HEAD` by reading the source changes (src/app.ts, src/http/request-log.ts, package.json, package-lock.json, test/helpers/app.ts) and the test names in test/request-logging.test.ts and test/request-log.test.ts, against spec.md. The test run recorded in test-result.json passed (exit 0, `bash scripts/test.sh && npm run build`).

## Spec compliance

- AC1 (one line per answered request with method, path without query, status, whole-millisecond duration): met. The line is written once on the response `close` event in `src/app.ts`; `formatRequestLine` rounds `ms` with `Math.round`.
- AC2 (no line for GET /health): met. The `close` handler returns early for GET and `/health`. Test "writes no line for GET /health".
- AC3 (no query string, body, header, cookie, session value or unmatched text): met. The line holds only the four fields; matched paths hold no free text because `:id` only matches a positive whole number. Tests "leaves the cookie, a header and the body out of the line" and "logs an unmatched URL as (unmatched) without its typed text".
- AC4 (error responses logged once with their status): met. Test "logs an error response once with its status".
- AC5 (client abandons the request, one line): met. Test "logs a client that aborts mid-request exactly once".
- AC6 (refused requests logged once with the matched path or `(unmatched)`): met. `findRoute` runs once before the origin, body and session checks, and its result decides the logged path. The later lookup is removed, and the not-found branch uses `found` as before. Tests "logs a foreign-origin POST once with its matched path", "logs an oversized body once with its matched path", "logs a body of the wrong type once with its matched path", "logs a request without a session once with its matched path".
- AC7 (pino pinned to one exact version, lock file records it, PR names the version and its Node `>=22` compatibility, tests cover AC1 to AC6): partly met. `pino` 10.4.0 is pinned exactly in package.json, and package-lock.json records `node_modules/pino` at 10.4.0 (checked by reading the lock). The installed `node_modules/pino/package.json` declares no `engines` field, so Node `>=22` compatibility is not verified here. This is stated in pr.md. The lock integrity values were not checked against the registry, which was unreachable in this run.

## Clashes with changes merged since the last verify

- issue-104 (the orders CSV export is written by `csv-stringify`; `csvField` and `csvLine` removed from `src/orders/csv.ts`): no clash.
  - `package.json` `dependencies` holds `csv-stringify` 6.9.0 and `pino` 10.4.0 side by side, with no conflict markers. `package-lock.json` has both entries and no conflict markers (checked by search).
  - No file that this change touches is in issue-104's scope: `src/app.ts`, `src/http/request-log.ts` and the test helper are not used by the CSV export. The CSV route (`src/orders/routes.ts`) still calls `ordersCsv`, and the request log names `/api/orders.csv` only as a matched path.
  - Shared names: `csvField` and `csvLine` are gone from `src/`; none of `logRequest`, `createRequestLogger`, `formatRequestLine`, `silent` appears in the issue-104 spec.
  - Layout: `package.json` dependencies stay in alphabetical order (`csv-stringify`, `pg`, `pino`).
- No other merged change is named in the run prompt. The earlier verify's clash check against the other merged specs is not repeated here.

## Correctness and code quality

- The `findRoute` move is a pure lookup, so routing and refusals are unchanged.
- The test helper passes a silent logger ahead of the caller's options, so a test-supplied logger wins.
- `createRequestLogger(destination?)`: the optional `destination` is used by the tests (`test/request-log.test.ts`, `test/request-logging.test.ts`), so it is not dead code. An earlier checkpoint called it an unused parameter; that is no longer true.
- No dead code found. No unrelated changes found in the source diff.
- `base: null` removes pid and hostname from each line, so a line holds only the four spec fields plus pino's envelope (level, time, msg).

## Findings

No new findings. Nothing was fixed in this run, and nothing is left open.

## Not verified

- Node `>=22` compatibility of pino 10.4.0 (AC7). The installed package declares no `engines` field, and the registry could not be reached.
- The `sha512` integrity values in `package-lock.json` for pino and its dependencies. `npm ci` in CI is the first check.
- A live server run with real traffic and its output on standard output. Only the automated tests were run.
