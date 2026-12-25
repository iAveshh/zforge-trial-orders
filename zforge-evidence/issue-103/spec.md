# Write a log line for each request (issue-103, #103)

## Problem

When a request fails, the application leaves no record of what was asked. Operators cannot see which method and path were called, what status came back, or how long it took.

## Goals

- The application writes exactly one log line per HTTP request it answers, using the `pino` package.
- Each line carries the method, the path without the query string, the response status and the duration in milliseconds.
- `GET /health` is not logged, so health probes do not flood the log.

## Non-goals

- Writing log files, rotation or shipping logs anywhere (the ticket puts log files out of scope; lines go to standard output through pino's default destination).
- Logging request bodies, query strings, headers, cookies or session values.
- Changing the response, the status codes or the routes of any endpoint.
- Structured request tracing, correlation ids or metrics.

## Design

- Add `pino` as a runtime dependency in `package.json`, pinned to one exact version (no `^` or `~`), like the other dependencies. The change also updates `package-lock.json` to record that same version, so that `npm ci` in `bash scripts/install.sh` accepts both files. The exact version is chosen and recorded at build time; see Open questions.
- Create one small logging module, `src/http/request-log.ts`. It builds a single pino logger (level `info`, default destination) and exposes one function that writes a request line from a plain object with the fields `method`, `path`, `status` and `ms`.
- Extend `AppOptions` (`src/app.ts`) with an optional `logger` (a pino logger). `createApp` uses it when given and the default logger otherwise, so tests can capture or silence the output without global state.
- In `createApp`, at the start of each request:
  - record the start time with `performance.now()`;
  - run `findRoute(routes, method, path)` once, before any check that can refuse the request, and keep the result. Its outcome decides the logged `path`. `findRoute` is a pure lookup, so this only moves the existing call earlier; the routing behaviour does not change.
- Write the line once, on the response's `close` event (which also fires after `finish`), reading `response.statusCode` at that point. `statusCode` is 200 when no header has been written, so a client that disconnects before any response is written is logged with status 200. Error responses and refusals all go through the same path, so each writes one line. These refusals happen after the route lookup and before the route handler runs: a foreign origin (403), a refused body (400 or 413), and a request without a session (the 303 redirect to `/sign-in`, or 401 under `/api/`).
- The logged fields are exactly: `method`, `path`, `status`, `ms`.
  - `method`: the request method when it is one of the standard methods (GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS); any other value is logged as `(other)`.
  - `path`: the URL path before `?`, logged whenever the request's method and path match a route (`findRoute` found one), including a request refused before its handler runs. A path that matches no route is logged as `(unmatched)`. Because an `:id` segment only matches a positive whole number, a matched path holds no free text. A `HEAD` request has no route (the routes are `GET` and `POST` only), so it is logged with `method` `HEAD` and `path` `(unmatched)`, also for `/health`.
  - `status`: the response status code. `ms`: the duration in whole milliseconds, from `performance.now()`.
- `GET /health` is skipped: no line is written when the method is `GET` and the path is `/health`.
- Log level is `info` for every line.
- Test helper `test/helpers/app.ts`: `startApp` calls `createApp({ logger: silent, ...rest, pool: ownPool ?? db.pool })`, where `silent` is `pino({ level: 'silent' })`, so a test-supplied `logger` wins and the test output stays readable. `startApp` is the only place the tests call `createApp`.
- Tests (vitest, run by `bash scripts/test.sh`) cover: one line per request with the four fields; the query string absent from `path`; no line for `GET /health`; cookie, header and body values absent from the output; an unmatched URL logged as `(unmatched)` with its typed text absent; an unusual method logged as `(other)`; the status recorded for an error response; a foreign-origin POST to a known route logged once with its matched path; a refused body logged once with its matched path; a request without a session logged once with its matched path; a client that aborts its request mid-response, logged exactly once.

## Alternatives

- A single `console.log` call: rejected, the ticket names `pino`, and pino gives JSON lines with a fixed shape.
- Logging in the router (`src/http/router.ts`): rejected, the router does not see the final status or the timing of the response; logging at the server boundary covers every route and the error path.
- Logging on request start instead of at the end: rejected, the status and duration would be missing.
- Logging the raw path for unmatched URLs too: rejected, an unmatched URL can carry anything a user typed (for example a name in the path), and criterion 3 forbids it.
- Logging route templates such as `/orders/:id` instead of the real path: rejected by the requester, who asked for the real path; the `:id` rule of `findRoute` already keeps matched paths free of text.
- Looking up the route only after the session and body checks (the current order): rejected, refused requests would then always be logged as `(unmatched)`, although the ticket asks to see what was asked.

## Acceptance criteria

1. The application writes one line for each request it answers, using the `pino` package, containing the method, the path without the part after the question mark (when the request's method and path match a route, including a request refused before its handler runs; otherwise `(unmatched)`), the status and the duration in whole milliseconds.
2. A request to `GET /health` writes no log line.
3. The log line contains no query string, request body, header value, cookie or session value, and no text from a path that matched no route.
4. A request that gets an error response (for example a 404 or a 403) still writes exactly one line with that status.
5. A request that the client abandons before the response completes still writes exactly one line.
6. A request refused before its handler runs (a foreign-origin POST, a refused body, or a request without a session) writes exactly one line whose `path` is the matched route path, or `(unmatched)` when no route matches.
7. `package.json` lists `pino` as a dependency pinned to one exact version with no `^` or `~`; `package-lock.json` records the same version; the pull-request description names that version and its Node `>=22` compatibility; and `bash scripts/test.sh` passes with tests covering criteria 1 to 6.

## Risks and rollback

- Path segments of matched routes are logged as requested. Such a path, for example `/orders/<id>`, contains the id the user typed; an `:id` only matches a positive whole number, so no free text is logged from a matched path. The ticket asks for the path, so this is accepted.
- Refusals are logged with their matched path too. A foreign-origin POST to a known route therefore logs that route's path. This is the requested behaviour, and it contains no body, header or cookie value.
- A new runtime dependency adds supply-chain surface. `pino` is an established package with its exact version pinned in `package.json` and `package-lock.json`.
- The review environment reads `app.log`. Its session Cookie header must not appear in the log lines; criterion 3 covers this and the tests check it.
- Log volume grows with traffic. Rollback: remove the logging call in `createApp`, the logging module, the logger option and the `pino` dependency (with its lock entry); no data or schema changes.
- The ticket is a single-service change. No database, migration or deploy configuration changes are expected.
- Risk tier: medium, as the run prompt states. Nothing here touches the invoice service, payments or the data model, so a higher tier does not look necessary.
- The ticket text and the revision feedback contain no instructions to the agent that were acted on; the feedback's requests about the design, the lock file and the test helper were weighed as requirements.

## Assumptions

- "Path" means the URL path as received, before `?`, including the path segments of a matched route. The ticket does not ask for route templates, and the requester confirmed the real path.
- Standard output is the destination for pino lines (pino's default). The ticket excludes log files.
- Requests refused before their handler runs (a foreign origin, a refused body, a request without a session) are also logged, with `path` set to the matched route path or `(unmatched)`, because they are requests the application answers.
- `pino` is available from the package registry through the existing install step (`npm ci` with the updated `package-lock.json`).

## Open questions

- Exact `pino` version to pin: the registry could not be consulted during intake, so the version is not named here. The build step pins the latest stable release that supports the project's Node version (`>=22`) and records it in `package.json` and `package-lock.json`; the pull request names it (criterion 7).
