# Review of issue-103 (request log), verify stage

Reviewed `git diff main...HEAD` by reading the source changes (src/app.ts, src/http/request-log.ts, package.json, package-lock.json, README.md, test/helpers/app.ts) and the test names in test/request-logging.test.ts and test/request-log.test.ts, against spec.md. Also checked the route patterns in src/**/routes.ts (every parameter is `:id`) and the `:id` matcher in src/http/router.ts (`^[1-9]\d{0,9}$` up to `MAX_ID`). The test run recorded in test-result.json passed (exit 0, `bash scripts/test.sh && npm run build`; 91 files, 1342 tests passed).

## Spec compliance

- AC1 (one line per answered request with method, path without query, status, whole-millisecond duration): met. The line is written once on the response `close` event in `src/app.ts`; `formatRequestLine` rounds `ms` with `Math.round`.
- AC2 (no line for GET /health): met. The `close` handler returns early for GET and `/health`. Test "writes no line for GET /health".
- AC3 (no query string, body, header, cookie, session value or unmatched text): met. The line holds only the four fields. A matched path holds no free text: every `:id` segment matches only a positive whole number, and every other segment must equal the route pattern exactly. Tests "leaves the cookie, a header and the body out of the line" and "logs an unmatched URL as (unmatched) without its typed text".
- AC4 (error responses logged once with their status): met. Test "logs an error response once with its status".
- AC5 (client abandons the request, one line): met. Test "logs a client that aborts mid-request exactly once".
- AC6 (refused requests logged once with the matched path or `(unmatched)`): met. `findRoute` runs once before the origin, body and session checks, and its result decides the logged path. The later lookup is removed, and the not-found branch uses `found` as before. Tests "logs a foreign-origin POST once with its matched path", "logs an oversized body once with its matched path", "logs a body of the wrong type once with its matched path", "logs a request without a session once with its matched path".
- AC7 (pino pinned to one exact version, lock file records it, PR names the version and its Node `>=22` compatibility, tests cover AC1 to AC6): partly met. `pino` 10.4.0 is pinned exactly in package.json, and package-lock.json records `node_modules/pino` at 10.4.0 (checked by reading the lock). The README and pr.md name the version. Node `>=22` compatibility is not verified here: the installed package declares no `engines` field, and the registry was not reachable in this run.

## Clashes with changes merged since the last verify

- The run prompt names no other merged change, so no clash check against other specs was needed in this run.

## Correctness and code quality

- The `findRoute` move is a pure lookup, so routing and refusals are unchanged.
- The test helper passes a silent logger ahead of the caller's options, so a test-supplied logger wins.
- `createRequestLogger(destination?)`: the optional `destination` is used by the tests, so it is not dead code.
- `base: null` removes pid and hostname from each line, so a line holds only the four spec fields plus pino's envelope (level, time, msg).
- No dead code and no unrelated changes found in the source diff.

## Findings

Found by the independent reviewer (checkpoint pre-done, verdict CONCERNS, no STOP), checked against the code:

- Fixed (commit 7290ae1): README.md said the change was "checked on Node 22.24.0". No artefact records a Node version, so the sentence was removed; the README now names only pino 10.4.0.
- Fixed (commit 7290ae1): test/request-logging.test.ts, a test named "writes no request line to standard output when the test helper gives no logger", uses `startApp`, which injects the silent logger, so it never exercised the default destination. It is renamed "keeps the request log of the test helper off standard output". Its assertions are unchanged.
- Not a defect, already disclosed: AC7's Node `>=22` compatibility and the lock integrity values are not verified (see below).
- Not changed, noted only: the tests use a fixed 100 ms settle delay, which could be flaky on a slow machine; `startApp` spreads `...rest` after `logger: silent`, so an explicit `logger: undefined` would switch to stdout. Neither occurs in the current tests.

Tests were rerun after these edits: `bash scripts/test.sh` passed (91 files, 1342 tests). Open, minor and not blocking: the 100 ms settle delay and the `...rest` ordering in `startApp` (both listed above as not changed).

## Not verified

- Node `>=22` compatibility of pino 10.4.0 (AC7). The installed package declares no `engines` field, and the registry could not be reached.
- The `sha512` integrity values in `package-lock.json` for pino and its dependencies. `npm ci` in CI is the first check.
- A live server run with real traffic and its output on standard output. Only the automated tests were run.
