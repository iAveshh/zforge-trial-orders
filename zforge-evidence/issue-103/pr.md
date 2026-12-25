# Write a log line for each request

## Why

When a request fails, the application leaves no record of what was asked, so operators cannot see the method, path, status and duration of a request.

## What changed

Planned, not built yet: `pino` is added as a pinned runtime dependency; one request-log module writes one JSON line per answered request (method, path before `?`, status, milliseconds); `GET /health` is not logged; requests refused before routing are logged with their matched route path, or `(unmatched)`; the test helper passes a silent logger by default.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` with tests for the one-line-per-request rule, the query string, the `/health` skip, absent cookie, header and body values, `(unmatched)` and `(other)`, error statuses, abandoned requests and refused requests.

## Risk and rollback

Medium tier. Logs grow with traffic; a new dependency adds supply-chain surface, pinned exactly. Rollback: remove the logging call, the logging module and the `pino` dependency. No data or schema changes.

## Out of scope

Log files, log rotation, log shipping, request bodies, headers, cookies, query strings, tracing and metrics.
