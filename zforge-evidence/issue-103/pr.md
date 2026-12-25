# Write a log line for each request

## Why

When a request fails, nothing records what was asked, which status came back or how long it took. Each request should leave one log line with the `pino` package.

## What changed

Planned, not built yet: add `pino` as a dependency; add a small request-log module; write one line per answered request (method, path without the query string, status, milliseconds) when the response finishes; skip `GET /health`; tests cover the four fields, the absence of query, body, header, cookie and session values, and the error-response case.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` with tests for acceptance criteria AC1 to AC6, then `npm run build`, and to check the emitted lines against the spec.

## Risk and rollback

Medium tier. Adds one runtime dependency (`pino`, pinned). Rollback: remove the logging call and the dependency; no data or schema changes.

## Out of scope

Log files, log shipping or rotation, request bodies, headers, cookies, query strings, response changes, tracing and metrics.
