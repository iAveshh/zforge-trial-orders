# Log one line per request

## Why

When a request fails, the application leaves no record of what was asked. Operators cannot see which method and path were called, what status came back, or how long it took.

## What changed

- Every HTTP request the application answers now writes one info-level JSON line to standard output through the `pino` package. The line has four fields: `method`, `path`, `status` and `ms` (duration in whole milliseconds).
- `path` is the request path without the query string when a route matched, including a request refused before its handler runs (a foreign-origin POST, a refused body, or a request without a session). A path that matches no route is logged as `(unmatched)`, so no text the user typed in an unknown path reaches the log. `method` is logged as `(other)` when it is not one of the standard methods.
- `GET /health` writes no line, so health probes do not flood the log.
- The line is written when the response closes, so an error response, a refusal and a client that abandons its request each write exactly one line with the status recorded at that point.
- The logger is an option of `createApp` (`logger`); the test helper passes a silent logger unless a test supplies its own.
- New runtime dependency: `pino` pinned to exactly `10.4.0` in `package.json`, with the same version and its integrity hash recorded in `package-lock.json`. pino 10.4.0 declares no Node `engines` field of its own; this project declares `>=22`, and the test suite and build pass on the project's Node.

## How verified

- `bash scripts/test.sh` (type check and the full test suite): passed.
- `npm run build`: passed.
- Tests added in `test/request-logging.test.ts` and `test/request-log.test.ts`, one per acceptance criterion below.
- AC1: test/request-logging.test.ts "writes one line per request with the four fields and no query string" - passed
- AC2: test/request-logging.test.ts "writes no line for GET /health" - passed
- AC3: test/request-logging.test.ts "leaves the cookie, a header and the body out of the line" and "logs an unmatched URL as (unmatched) without its typed text" - passed
- AC4: test/request-logging.test.ts "logs an error response once with its status" - passed
- AC5: test/request-logging.test.ts "logs a client that aborts mid-request exactly once" - passed
- AC6: test/request-logging.test.ts "logs a foreign-origin POST once with its matched path", "logs an oversized body once with its matched path", "logs a body of the wrong type once with its matched path" and "logs a request without a session once with its matched path" - passed
- AC7: package.json and package-lock.json pin pino 10.4.0 with no range operator; `bash scripts/test.sh` passes - passed

Not verified: no manual check of the running server's standard-output log. The deploy stage runs the application against a temporary database, and the log lines are not inspected there.

## Risk and rollback

- Matched paths are logged as requested, for example `/api/orders/123/lines`. The only parameter in a route is `:id`, which matches a positive whole number only, so a matched path holds digits and no free text.
- A new runtime dependency adds supply-chain surface. It is pinned exactly in both files.
- Log volume grows with traffic. Rollback: remove the logging call in `createApp`, the logging module, the logger option and the `pino` dependency with its lock entry. No data or schema changes.

## Out of scope

- Log files, rotation, and shipping logs anywhere (standard output only).
- Request bodies, query strings, headers, cookies and session values in the log.
- Route templates in the log, correlation ids, and metrics.
