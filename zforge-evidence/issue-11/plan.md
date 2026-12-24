# Plan: report the database and the invoice service on /health (issue-11)

## Summary

Replace the constant `GET /health` answer with a check of the database (`SELECT 1` through the existing pool, with a per-query `query_timeout` of 2000 ms plus a 2 second race timer) and of the invoice service (`GET <invoiceServiceUrl>/health` with a 2 second abort signal). The answer is `{ status, database, invoiceService }`: HTTP 200 when both are `"ok"`, otherwise HTTP 503. Each task starts with the failing test and ends with the tree green.

Tier: medium. Tasks: 3 (two commits; task 3 is the full check and makes no commit).

## Acceptance criteria map

| AC | Covered by |
|---|---|
| AC1 healthy answer 200 with three "ok" | Task 1 (catalogue health test) |
| AC2 database does not answer → database down, 503 | Task 1 (health.test.ts, rejecting pool) |
| AC3 invoice service refused / non-200 / wrong body → down, 503 | Task 1 (health.test.ts, stopped, 500, `{"status":"no"}`) |
| AC4 invoice service hangs → 503 within 3 s | Task 1 (health.test.ts, silent raw server) |
| AC5 database query hangs → 503 within 3 s | Task 1 (health.test.ts, never-resolving pool) |
| AC6 only the keys status, database, invoiceService | Task 1 (`toEqual` on whole body in every down case) |
| AC7 query object carries `query_timeout: 2000`; nothing else changes | Task 1 (recording fake pool test) |
| AC8 docs and all tests updated | Task 1 (catalogue, shutdown), Task 2 (docs), Task 3 (full run) |

## Conventions for every task

- Test command: `bash scripts/test.sh` (type check, `npm test`, invoice service pytest). Expected at the end of each task: exit 0.
- Build command: `npm run build`. Expected: exit 0.
- Database: the test helpers read `DATABASE_URL` or `ZFORGE_DB_URL` (`src/db/url.ts`, used by `test/helpers/database.ts`). The run uses the value from the environment; no value is written into any file.
- No `any` casts in `src/`. Test-only casts to `pg.Pool` for fake pools are allowed.
- Every down case in `test/health.test.ts` checks the whole body with `toEqual`. Where a case does not break the invoice service, that case starts a real invoice service and expects `invoiceService: 'ok'`.

## Task 1: Health answer reports both parts (route, catalogue, shutdown and health tests)

Files: `test/catalogue.test.ts`, `test/shutdown.test.ts`, `test/health.test.ts` (new), `src/app.ts`.

Why one task: `test/shutdown.test.ts` starts the app without an invoice service, so as soon as the route answers 503 (step 1c) that test must already expect the down answer. The shutdown edit is therefore part of the same red-green step and the same commit, so the tree is green at the end of the task.

Step 1a. Red: edit `test/catalogue.test.ts`.
- Add the import `import { startInvoiceService, type Running } from './helpers/invoice-service.js';` (`Running` is the exported type with `url` and `stop()`).
- Keep the file-level setup in variables: in the file-level `beforeAll`, `invoice = await startInvoiceService();` first, then `app = await startApp({ invoiceServiceUrl: invoice.url });` (today it is `app = await startApp();`, which uses the default `http://127.0.0.1:3100`, where nothing listens).
- In `afterAll`, `await app.stop()`, then `await invoice.stop()`.
- Change the `health` test (lines 11 to 17) to expect status 200 and `toEqual({ status: 'ok', database: 'ok', invoiceService: 'ok' })`.

Step 1b. Red: edit `test/shutdown.test.ts`.
- Before the spawn (line 52), `const invoicePort = await freePort();` (`freePort` is async, line 37), so no invoice service listens there.
- In the spawn `env` (line 54), keep `...process.env, DATABASE_URL: db.url, PORT: String(port), HOST: '127.0.0.1'` and add `INVOICE_PORT: String(invoicePort)`.
- Replace the `/health` assertion (line 68) with: `const health = await fetch(`http://127.0.0.1:${port}/health`);` then `expect(health.status).toBe(503);` and `expect(await health.json()).toEqual({ status: 'down', database: 'ok', invoiceService: 'down' });`.
- The SIGTERM timing checks (lines 70 to 74) stay unchanged.
- Note: `scripts/test.sh` does not run `npm run build`. This test compiles its own copy of the app into a temp directory in `beforeAll` (lines 19 to 27), so it does not depend on `dist/` being current.

Step 1c. Red: create `test/health.test.ts` using `startApp`, `startInvoiceService`, `startFixedService` (`./helpers/app.js`, `./helpers/invoice-service.js`) and `createServer` (`node:net`):
- invoice service stopped (`startInvoiceService()`, then `stop()` before the request) → 503, `{ status: 'down', database: 'ok', invoiceService: 'down' }`.
- `startFixedService(500, '{}')` → 503, `{ status: 'down', database: 'ok', invoiceService: 'down' }`.
- `startFixedService(200, '{"status":"no"}')` → 503, `{ status: 'down', database: 'ok', invoiceService: 'down' }`.
- raw `net.createServer` that accepts connections and never writes; the server keeps every accepted socket in a list. In teardown the test calls `destroy()` on each kept socket, then `close()` on the server (`net.Server` has no `closeAllConnections()`, which exists only on the `node:http` server). Expected → 503, `{ status: 'down', database: 'ok', invoiceService: 'down' }`, elapsed under 3000 ms.
- `startApp({ pool: rejectingPool, invoiceServiceUrl })` where the fake `query` returns `Promise.reject(new Error('gone'))`, with a real invoice service started and expected `ok` → 503, `{ status: 'down', database: 'down', invoiceService: 'ok' }`.
- fake pool whose `query` records its argument and returns a never-resolving promise, with a real invoice service started and expected `ok` → 503, `{ status: 'down', database: 'down', invoiceService: 'ok' }`, elapsed at least 1900 ms and under 3000 ms. The same fake asserts the recorded argument is an object with `text === 'SELECT 1'` and `query_timeout === 2000` (AC7).
- Command: `bash scripts/test.sh`. Expected: the new health cases, the catalogue `health` test and the shutdown assertion fail against the constant route.

Step 1d. Green: edit `src/app.ts`.
- Replace the `HEALTH` constant's `handle` with an async handler that receives `{ pool, invoiceServiceUrl }` from its `Context` (the router already passes both). `createApp` is unchanged.
- Database check: `import type { QueryConfig } from 'pg'`; declare `const query: QueryConfig & { query_timeout: number } = { text: 'SELECT 1', query_timeout: 2000 };` and race `pool.query(query)` against a 2000 ms timer, clearing the timer in `finally`. A throw or a timeout gives `'down'`; log with `console.error`. No cast to `any`.
- Invoice check: `fetch(`${invoiceServiceUrl}/health`, { signal: AbortSignal.timeout(2000) })`. `'ok'` only when the status is 200 and the JSON body deep-equals `{ status: 'ok' }`. Any other outcome (refused, timeout, other status, bad JSON) gives `'down'`; log with `console.error`.
- Run both checks with `Promise.all`. Reply `{ status: allOk ? 'ok' : 'down', database, invoiceService }`, HTTP 200 when both are ok, otherwise 503.
- Route stays `GET`, `/health`, unauthenticated.
- Command: `bash scripts/test.sh`, then `npm run build`. Expected: both exit 0. If the type check rejects the `query_timeout` literal, adjust only the local type declaration in `src/app.ts`; do not change the pool or `@types/pg`.

Step 1e. Commit: `Report the database and the invoice service on /health (issue-11)`.

## Task 2: Document the new health answer

Files: `docs/api.md`.

- Replace line 7 (`GET /health` returns `{ "status": "ok" }`) with a description of the body `{ "status", "database", "invoiceService" }`, each `"ok"` or `"down"`, HTTP 200 when both are ok and 503 otherwise, and that the answer carries no error details.
- Why no failing test: this is a documentation-only change, and no test reads `docs/api.md`, so there is no red step. The check is concrete instead: read the section back and confirm it names the three keys `status`, `database`, `invoiceService`; that each part is `"ok"` or `"down"`; that the answer is HTTP 200 when both are ok and 503 otherwise; and that it carries no error details. Command: `bash scripts/test.sh`, expected exit 0 (no code change).
- Commit: `Describe the /health answer in the API docs (issue-11)`.

## Task 3: Full check before verify

- Command: `npm run build`. Expected: exit 0.
- Command: `bash scripts/test.sh`. Expected: exit 0, including all health tests, the shutdown test and the invoice service tests.
- No commit. Its result is evidence for verify.

## Notes for build and verify

- `scripts/deploy-sandbox.mjs` and `scripts/start.sh` are not changed. With both parts running, `/health` answers 200 and the deploy check passes.
- The `aiReview.e2e.ready` probe (`http://127.0.0.1:3000/health`) may see 503 until the invoice service listens; `startApp` keeps polling through non-2xx/3xx answers. Verify checks that the probe becomes ready once both parts run.
- The recording fake pool shows the query object has the right shape. It does not show that `pg` honours `query_timeout` on a real pool; the race timer is what guarantees the 3 second answer, and the plan does not claim more.
- Out of scope: `invoice-service/`, pool settings, other routes, alerts, caching, retries.
