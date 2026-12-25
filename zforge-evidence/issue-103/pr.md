# Write a log line for each request

## Why

When a request fails, the application left no record of what was asked. Operators could not see which method and path were called, what status came back, or how long it took. This change writes one log line per answered request, so that failures can be traced.

## What changed

- A new module, `src/http/request-log.ts`, builds one `pino` logger at level `info` (standard output, pino's default destination) and writes a line from four fields: `method`, `path`, `status` and `ms`.
- `src/app.ts` routes each request once, before any refusal check, and writes its line when the response closes. So an error response, a refusal (foreign origin, refused body, no session) and a client that abandons the request each write exactly one line.
- The logged `path` is the real path without the query string, but only when a route matched. An unmatched URL is logged as `(unmatched)`, and a method outside the seven standard ones as `(other)`. A matched path holds no free text, because an `:id` only matches a positive whole number.
- `GET /health` is not logged, so health probes do not flood the log.
- `AppOptions` takes an optional `logger`. The test helper passes a silent logger unless a test supplies its own, so test output stays readable.
- `pino` 10.4.0 is added as a runtime dependency, pinned exactly in `package.json`, with `package-lock.json` recording the same version.

## How verified

- AC1: test/request-logging.test.ts "writes one line per request with the four fields and no query string" - passed
- AC2: test/request-logging.test.ts "writes no line for GET /health" - passed
- AC3: test/request-logging.test.ts "leaves the cookie, a header and the body out of the line" and "logs an unmatched URL as (unmatched) without its typed text" - passed
- AC4: test/request-logging.test.ts "logs an error response once with its status" - passed
- AC5: test/request-logging.test.ts "logs a client that aborts mid-request exactly once" - passed
- AC6: test/request-logging.test.ts "logs a foreign-origin POST once with its matched path", "logs an oversized body once with its matched path", "logs a body of the wrong type once with its matched path" and "logs a request without a session once with its matched path" - passed
- AC7: `package.json` and `package-lock.json` both pin `pino` 10.4.0, read by hand; the test script passed - passed for the pin and the lock; the Node `>=22` compatibility of pino 10.4.0 was not checked - not verified

Commands run: `bash scripts/test.sh` (typecheck, the full test suite: 86 files, 1316 tests passed) and `npm run build`. Both exited 0.

Also covered by unit tests in test/request-log.test.ts: the four-field line, no extra fields, rounding of `ms`, the seven standard methods, `(other)` and `(unmatched)`.

Not verified:
- Node `>=22` compatibility of pino 10.4.0, which the spec asks this description to name. The installed `pino` package declares no `engines` field, and `thread-stream` 4.2.1 requires Node `>=20`. The suite passed on the runner's Node version. The registry could not be reached in this run, so the claim was not checked against it.
- The `sha512` integrity values recorded in `package-lock.json` for pino and its dependencies. They were not checked against the registry; `npm ci` in CI is the first check.
- A live server run with real traffic and its output on standard output. Only the automated tests were run.

## Risk and rollback

- Matched paths are logged as requested, including the `:id` the user typed (a positive whole number). The ticket asks for the real path, so this is accepted.
- Refused requests are logged with their matched path. This contains no body, header or cookie value.
- A new runtime dependency adds supply-chain surface: `pino` and eleven transitive packages.
- Log volume grows with traffic. Rollback: remove the logging call in `createApp`, the logging module, the logger option and the `pino` dependency with its lock entries. No data or schema changes, and no deploy configuration changes.

## Out of scope

- Writing log files, rotation, or shipping logs anywhere. Lines go to standard output only.
- Logging request bodies, query strings, headers, cookies or session values.
- Changing responses, status codes or routes.
- Request tracing, correlation ids and metrics.
