# Plan: write a log line for each request (issue-103, PR 118)

## Summary

Add `pino` as a pinned runtime dependency, one request-log module, a `logger` option on `createApp`, and the logging call on each response's `close` event. `GET /health` is skipped. The test helper passes a silent logger. Tests cover acceptance criteria 1 to 6; criterion 7 is checked by the dependency task and the pull-request description.

Tier: medium. Tasks: 6.

## Blocker to confirm before the build starts

`bash scripts/install.sh` runs `npm ci`, which only accepts a `package-lock.json` that matches `package.json`. Recording `pino` and its registry integrity hash in the lock needs `npm install` (or an equivalent registry lookup), and the allowed project commands do not include it. Task 1 therefore has an explicit stop rule: if the build cannot record the exact version and integrity in `package-lock.json` with the allowed commands, it stops at Task 1, makes no other change, and comments on the PR. A person then decides how the lock is updated (for example, by allowing a registry lookup in the build run) before the build is resumed. Tasks 2 to 6 import or depend on `pino`, so they cannot pass unless Task 1 passes; the build does not start them after a halt at Task 1.

## Task 1: pin pino as a runtime dependency

Files: `package.json`, `package-lock.json`.

- Choose the latest stable `pino` release that supports Node `>=22`, as criterion 7 requires. Record the exact version (no `^` or `~`) in `dependencies`.
- Record the same version and its registry integrity in `package-lock.json` (the root `packages` entry and the `node_modules/pino` entry, with its transitive dependencies).
- Verification: `bash scripts/install.sh` exits 0 (`npm ci` accepts both files).
- Expected result: `passes`.
- Commit message: `Add pino as a pinned runtime dependency`.

## Task 2: the request-log module, with its test first

Files: `test/request-log.test.ts` (new), `src/http/request-log.ts` (new).

- Test first: `test/request-log.test.ts` imports `formatRequestLine` and `createRequestLogger` (names fixed here) and checks, using a pino logger that writes to an in-memory stream: the four fields `method`, `path`, `status`, `ms` (ms a whole number); `method` mapped to `(other)` for a non-standard method (standard: GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS); `path` set to `(unmatched)` when the caller says no route matched; `level` is `info`.
- Run: `bash scripts/test.sh`. Expected result before the implementation: the new test file fails (module not found); the rest of the suite is not yet run as a gate for this task.
- Implementation: `src/http/request-log.ts` exports `createRequestLogger(destination?)` (builds one pino logger, level `info`, default destination when none is given) and `logRequest(logger, { method, path, status, ms })` (writes one line from a plain object, applying the `(other)` rule). It does not read headers, cookies, bodies or query strings.
- Verification: `bash scripts/test.sh`. Expected result: `passes`.
- Commit message: `Add the request-log module`.

## Task 3: the logger option and the logging call in createApp

Files: `src/app.ts`, `test/request-logging.test.ts` (new).

- Test first: `test/request-logging.test.ts` starts apps with `startApp({ logger })` (the helper passes it through, see Task 4) and checks criteria 1 to 6:
  - one line per request with the four fields; the query string is absent from `path`;
  - no line for `GET /health`;
  - cookie, header and body values absent from the output (a body value and a session cookie are sent and must not appear);
  - an unmatched URL is logged as `(unmatched)` and its typed text is absent;
  - an unusual method (for example `PROPFIND`) is logged as `(other)`;
  - an error response (a 404) is logged once with its status;
  - a foreign-origin POST to a known route is logged once with its matched path;
  - a refused body (oversized or wrong type) is logged once with its matched path;
  - a request without a session is logged once with its matched path (303 to `/sign-in`, or 401 under `/api/`);
  - a `HEAD` request is logged with method `HEAD` and path `(unmatched)`, also for `/health`;
  - a client that aborts mid-response is logged exactly once.
- Run: `bash scripts/test.sh`. Expected result before the implementation: the new tests fail.
- Implementation in `src/app.ts`:
  - `AppOptions` gets `logger?: pino.Logger`; `createApp` uses `options.logger ?? createRequestLogger()`.
  - At the start of each request: record `performance.now()`; run `findRoute(routes, method, path)` once, before the foreign-origin check, and keep the result. Its outcome decides the logged `path` (the matched route path string as requested, or `(unmatched)`). The routing behaviour does not change.
  - Log once on the response's `close` event, reading `response.statusCode`, with `ms` from `performance.now()`. Skip the line when the method is `GET` and the path is `/health`.
  - The existing control flow, error handling and responses are unchanged.
- Verification: `bash scripts/test.sh`. Expected result: `passes`, with the existing tests unchanged.
- Commit message: `Log one line per request from createApp`.

## Task 4: the test helper uses a silent logger by default

Files: `test/helpers/app.ts`.

- `startApp` calls `createApp({ logger: silent, ...rest, pool: ownPool ?? db.pool })`, where `silent` is `pino({ level: 'silent' })`, so a test-supplied `logger` wins.
- `startApp` stays the only place the tests call `createApp` (an existing source-scan test in `test/accounts.test.ts` checks the call site).
- Test first: add to `test/request-logging.test.ts` a test that a request through `startApp()` with no logger argument writes no line to standard output (spy on `process.stdout.write`). Before this task it fails only if the helper lacks the silent logger; the build runs it after Task 3 and before the helper change, and it must fail there, then pass after the change.
- Verification: `bash scripts/test.sh`. Expected result: `passes`.
- Commit message: `Silence request logs in the test helper`.

## Task 5: the production entry point keeps the default logger

Files: `src/server.ts` (read-only check; change only if needed).

- Confirm `createApp({ pool, invoiceServiceUrl })` in `src/server.ts` needs no change: the default logger writes to standard output. No edit is expected.
- Verification: `npm run build`. Expected result: `passes`.
- Commit message: none if unchanged.

## Task 6: full verification

- Verification: `bash scripts/test.sh` and `npm run build`. Expected result: both `passes`.
- Check: `package.json` lists `pino` with an exact version, and `package-lock.json` records the same version (criterion 7).
- Check: the pull-request description (`zforge-evidence/issue-103/pr.md`, written at verify) names that exact version and its Node `>=22` support (criterion 7). The build records the version in its final output so verify can name it.
- No commit; the change is complete when Tasks 1 to 5 are committed.

## Acceptance criteria mapping

- Criterion 1 (one line, four fields, pino): Tasks 2 and 3.
- Criterion 2 (no line for `GET /health`): Task 3.
- Criterion 3 (no query string, body, header, cookie, session or unmatched text): Tasks 2 and 3.
- Criterion 4 (error response logged once with its status): Task 3.
- Criterion 5 (abandoned request logged once): Task 3.
- Criterion 6 (refusals before the handler logged once with matched path or `(unmatched)`): Task 3.
- Criterion 7 (exact pino version in `package.json` and lock; PR names it; tests pass): Tasks 1, 6, and the PR description.

## Notes

- `formatting`: zforge formats the change's files; no formatting step is planned.
- Local-service variables: the tests read `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL` from the environment; nothing here starts or configures a service.
- Rollback: remove the `createApp` logging call, `src/http/request-log.ts`, the logger option and the `pino` dependency with its lock entry. No data or schema change.
