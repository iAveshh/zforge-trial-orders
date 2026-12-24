# Report the database and the invoice service on /health

## Why

`GET /health` always answered `{ "status": "ok" }` with HTTP 200, whatever the state of its parts. When the database was gone or the invoice service had stopped, the page still said ok, so an operator could not see from `/health` which part was down.

## What changed

- `GET /health` now checks the database (`SELECT 1` through the existing pool, with a per-query `query_timeout` of 2 seconds and a 2 second race timer) and the invoice service (`GET <invoiceServiceUrl>/health` with a 2 second timeout). Each check is `"ok"` or `"down"`. Only a 200 whose body is exactly `{ "status": "ok" }` counts as the invoice service being up.
- The answer is `{ "status", "database", "invoiceService" }`. `status` is `"ok"` only when both parts are ok. HTTP 200 when both are ok, 503 otherwise.
- Check errors are logged on the server with `console.error` and are not sent to the client.
- `docs/api.md` describes the new body and the 503 answer.
- Tests: the `health` test in `test/catalogue.test.ts` uses a real invoice service and expects the new body. `test/shutdown.test.ts` expects the 503 answer with the invoice service down. The new `test/health.test.ts` covers each down case, the 3 second limit when either part hangs, and the query timeout.

## How verified

`bash scripts/test.sh` runs the typecheck, the vitest suite (138 tests in 14 files, all passed) and the pytest suite for `invoice-service` (20 tests, all passed). `npm run build` exited 0. The test output is in the evidence folder.

- AC1: test/catalogue.test.ts, "health answers ok" - passed
- AC2: test/health.test.ts, "answers 503 when the database query fails" - passed
- AC3: test/health.test.ts, "answers 503 when the invoice service is stopped", "answers 503 when the invoice service fails", "answers 503 when the invoice service gives the wrong body" - passed
- AC4: test/health.test.ts, "answers 503 within 3 seconds when the invoice service never answers" - passed
- AC5: test/health.test.ts, "answers 503 within 3 seconds when the database query never answers" - passed
- AC6: test/health.test.ts, the down-answer tests check the whole body with toEqual, so no other key can appear - passed
- AC7: test/health.test.ts, "gives the query a 2 second timeout and waits about that long" (records the query object and checks query_timeout is 2000) - passed; npm run build - passed
- AC8: docs/api.md updated; scripts/test.sh and the updated and new tests - passed

Not verified:
- The live e2e readiness probe (`aiReview.e2e.ready`, `http://127.0.0.1:3000/health`): confirmed by reading `.zforge/zforge.mjs` (it treats 200 to 399 as ready and keeps polling through 503). The services were not started in this run, so it was not observed.
- The query timeout firing on a real pg client: the tests use fake pools for the hang cases. The happy path runs the per-query setting on a real client.
- The timing tests for "never answers" ran at about 2.2 to 2.3 seconds against the 3 second limit, which leaves a margin of under a second on a slow machine.
- The tool-based `/security-review` (denied in this run). The security review is a manual read.
- The four-agent `/simplify` pass (not run; an inline read was done instead).
- The base: the local `origin/main` ref was used, because fetching origin was denied in this run.
- Open, not fixed: when the database is hung or saturated, each `/health` call can leave a pg-pool waiter queued. The 2 second race bounds the answer's latency but does not remove the waiter, and the pool has no connection timeout. Fixing it changes the approved design, so a human should decide.
- Open, not fixed: each `/health` call costs one database query and one outbound request, with no rate limit or cache (accepted by the spec).
- Open, not fixed: log volume during an outage (a stack trace each time a probe fails).

## Risk and rollback

- API contract change: `GET /health` now returns 503 when a part is down, and the body has two more keys. Probes or dashboards that read only the HTTP status will see 503 during an outage, which is the intended result. Consumers that expected exactly `{ "status": "ok" }` will see the new keys.
- Monitoring and logging: check errors are logged on the server with `console.error`, so an outage with frequent probes writes a log entry on each call.
- The deploy check in `scripts/deploy-sandbox.mjs` requires 200 from both parts, so a part that is down now fails it, as intended.
- Load: each call runs one query and one HTTP request. The pool and the other routes are unchanged. The waiter item above is the main open risk.
- Rollback: revert the commit on the PR branch. There is no schema, data or configuration change.

## Out of scope

- Alerts, notifications and dashboards.
- Changing the invoice service's own `GET /health` answer; it is read as is.
- Error details, versions or connection strings on `/health`.
- Retries, caching of the health answer, or changes to the order, invoice or catalogue pages.
- Any change to the pool's settings or to the query timeout of any route other than `/health`.
