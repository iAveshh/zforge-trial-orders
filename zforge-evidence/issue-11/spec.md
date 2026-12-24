# Report the database and the invoice service on the health page (issue-11, #11)

## Problem

`GET /health` in `src/app.ts` always answers `{ "status": "ok" }` with HTTP 200, whatever the state of its parts. When the database is gone or the invoice service (`invoice-service/server.py`, which answers its own `GET /health`) has stopped, the page still says ok, so an operator cannot see from `/health` which part is down.

## Goals

- `GET /health` reports the state of each part: `database` and `invoiceService`, each `"ok"` or `"down"`.
- `status` is `"ok"` only when both parts are ok, otherwise `"down"`.
- HTTP 200 when both parts are ok; HTTP 503 when any part is down.
- The answer arrives within 3 seconds, also when a part hangs.

## Non-goals

- Alerts, notifications and dashboards (out of scope in the ticket).
- Changing the invoice service's own `GET /health` answer (`{"status": "ok"}`); it is read as is.
- Reporting error details, versions or connection strings on `/health`.
- Retries, caching of the health answer, or any change to the order, invoice or catalogue pages.

## Design

- `src/app.ts`: replace the constant `HEALTH` route with a handler that runs two checks in parallel and builds the answer:
  - Database: run `SELECT 1` through the existing `pool` (from `AppOptions`). The check counts as `"down"` when the query throws or when it has not finished after 2 seconds (a `Promise.race` with a timer that is cleared when the query ends).
  - Invoice service: `GET <invoiceServiceUrl>/health` with `AbortSignal.timeout(2000)`. `"ok"` only for a 200 response whose JSON body is `{ "status": "ok" }`; anything else (refused, timeout, other status, bad JSON) is `"down"`.
  - Response: `{ status, database, invoiceService }` as JSON; `status` 200 when both are `"ok"`, otherwise 503.
- Both checks are awaited together, so the worst case is about 2 seconds plus the response time, inside the 3 second limit.
- Errors from the checks are logged with `console.error` (as the invoice client does) and not sent to the client.
- The route stays unauthenticated and keeps the `GET` method and the `/health` path.
- Tests (`test/`, run by `bash scripts/test.sh`):
  - `test/catalogue.test.ts`: its file-level `beforeAll` calls `startApp()` with no invoice service, so the default `127.0.0.1:3100` has no listener and the existing `health` test (expects `{ status: 'ok' }`) would now get 503. Change the file-level setup to start the real invoice service with `startInvoiceService()` from `test/helpers/invoice-service.ts`, pass its URL to `startApp({ invoiceServiceUrl })`, stop it in `afterAll`, and make the `health` test expect 200 and `{ status: 'ok', database: 'ok', invoiceService: 'ok' }`.
  - `test/shutdown.test.ts` line 68: `dist/server.js` reads `INVOICE_PORT` (default 3100) and `DATABASE_URL`, and the test sets `DATABASE_URL`, so the database check passes. Set `INVOICE_PORT` in the spawn environment to a `freePort()` that has no listener, and change the assertion to the exact down answer: status 503, body `{ status: 'down', database: 'ok', invoiceService: 'down' }`. The SIGTERM timing checks stay unchanged.
  - New health tests, in a new file `test/health.test.ts` using `startApp` and `startFixedService` from the helpers:
    - invoice service stopped (a `startInvoiceService()` that is stopped before the request) → 503, `invoiceService: "down"`, `status: "down"`;
    - invoice service answering a non-ok status (`startFixedService(500, '{}')`) and a body that is not `{ "status": "ok" }` (`startFixedService(200, '{"status":"no"}')`) → 503, `invoiceService: "down"`;
    - invoice service that never answers → 503, `invoiceService: "down"`, reply in under 3 seconds (AC4). `startFixedService` always answers, so this case needs a raw server (`net.createServer`) that accepts the connection and never writes a response;
    - database unreachable (a `pool` whose `query` rejects, passed through `startApp({ pool })`) → 503, `database: "down"` (AC2);
    - database query that never finishes (a fake `pool` whose `query` returns a promise that never resolves; the handler calls `pool.query`, so the fake is exercised) → 503, `database: "down"`, and the elapsed time is at least about 2 seconds, which shows the timeout ran, and under 3 seconds (AC5);
    - every down answer has exactly the keys `status`, `database`, `invoiceService` and no message, host or port (AC6), checked with `toEqual` on the whole body.
- `docs/api.md` line 7 describes the old answer; update it to describe the new body and the 503 case in the same change.
- No change to `invoice-service/`, `scripts/deploy-sandbox.mjs` or `scripts/start.sh`. Checked: `start.sh` starts the invoice service on `INVOICE_PORT` (default 3100) and `dist/server.js` reads the same variable, so the e2e wiring matches; `deploy-sandbox.mjs` starts the invoice service on a free port, checks its `/health`, then starts the app with the same `INVOICE_PORT`, so the deploy check gets 200 from both when both parts run.

## Alternatives

- Ping the invoice service's `/health` only through the app's invoice client (`askInvoiceService`): rejected, it posts invoices and does not answer a health question.
- Run the database check with `statement_timeout` only: rejected as the sole guard, because a pool with no free connection can make `pool.connect` wait with no query timeout; the timer in the race covers both cases.
- Return the reasons for "down" in the body: rejected, it would leak internal detail on an unauthenticated route.

## Acceptance criteria

1. `GET /health` returns `{ "status": "ok", "database": "ok", "invoiceService": "ok" }` with HTTP status 200 when the database answers `SELECT 1` and the invoice service answers 200 with `{ "status": "ok" }`.
2. When the database does not answer, `GET /health` returns `"database": "down"`, `"status": "down"` and HTTP status 503.
3. When the invoice service refuses the connection, returns a non-200 status or an answer that is not `{ "status": "ok" }`, `GET /health` returns `"invoiceService": "down"`, `"status": "down"` and HTTP status 503.
4. When the invoice service accepts the connection but never answers, `GET /health` returns HTTP 503 with `"invoiceService": "down"` within 3 seconds.
5. When the database query does not finish within 2 seconds (for example a hanging connection), `GET /health` returns HTTP 503 with `"database": "down"` within 3 seconds.
6. The `/health` answer contains only the keys `status`, `database` and `invoiceService`, with no error message, host, port or connection string.
7. `docs/api.md` describes the new body and the 503 answer, and `bash scripts/test.sh` passes, including the updated `health` test in `test/catalogue.test.ts`, the adjusted assertion in `test/shutdown.test.ts`, and the new health tests.

## Risks and rollback

- Load: each `/health` call runs one query and one HTTP request. The 2 second limit releases the HTTP response only. A hung `SELECT 1` keeps its pool connection until the query ends or the driver gives up, so repeated probes against a hung database can hold up to the pool's size of connections and stall other routes. A per-query timeout is not added: `query_timeout` in `pg` is a pool-wide setting that would change every route, and this change does not alter the pool. The probe frequency is the operator's control; no caching is added.
- Deploy check: `scripts/deploy-sandbox.mjs` requires 200 from both parts. A part that is down now yields 503 and fails the check, which is the intended result.
- The `aiReview.e2e.ready` probe (`http://127.0.0.1:3000/health`): `start.sh` starts the invoice service and the app at the same time, so the probe can get 503 for a moment until the invoice service listens. The probe must keep polling until 200; check that in verify.
- The ticket and the repository contain no instructions to change gates, configuration, workflows or secrets; none were followed.
- Rollback: revert the commit on the PR branch. No schema, data or configuration change.
- Tier: medium is consistent with the change (one route, no data change, no auth change).

## Assumptions

- The database check uses the existing `pool`; the app has no separate health connection.
- The invoice service's base URL is the `invoiceServiceUrl` option (default `http://127.0.0.1:3100`), and its `GET /health` is reachable at that URL.
- "Down" covers both "does not answer" and "answers with an error", as the ticket asks for a part that does not answer; a wrong answer is treated the same way.
- The 2 second database and invoice limits leave room inside the 3 second requirement.
- The change is issue 11 (`#11`): the change id is `issue-11` and the ticket file does not state a number; the requester can correct it in a comment.
- No Jira project is configured (`jira` is not set in `zforge.yaml`), so the title has no Jira id.

## Open questions

- Is a 503 during start-up, before the invoice service listens, acceptable for the `aiReview.e2e.ready` probe (`http://127.0.0.1:3000/health`)? The spec assumes yes, and verify checks that the probe still becomes ready once both parts run.
