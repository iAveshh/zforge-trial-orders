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

- Add `pino` as a runtime dependency in `package.json`, version pinned exactly like the other dependencies. `bash scripts/install.sh` installs it.
- Create one small logging module (for example `src/http/request-log.ts`) that builds a single pino logger and exposes one function that writes a request line from a plain object.
- Extend `AppOptions` (`src/app.ts`) with an optional `logger` (a pino logger). `createApp` uses it when given and the default logger otherwise, so tests can capture the output without global state.
- In `createApp`, record a start time when a request arrives and write the line once, on the response's `close` event (which also fires after `finish`), reading `response.statusCode` at that point. A client that disconnects before the response is complete still gets one line, with the status the response had reached. Error responses go through the same path.
- The logged fields are exactly: `method`, `path`, `status`, `ms`.
  - `method`: the request method when it is one of the standard methods (GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS); any other value is logged as `(other)`.
  - `path`: the URL path before `?`, logged only when the request matched a route (`findRoute` found one). A request that matched no route, or was refused before routing (a foreign origin, a refused body), is logged with `path` set to `(unmatched)`. Route matching already happens in `createApp`, so no extra lookup is needed.
  - `status`: the response status code. `ms`: the duration in whole milliseconds, measured with `performance.now()`.
- `GET /health` is skipped: no line is written when the method is `GET` and the path is `/health`.
- Log level is `info` for every line.
- Tests (vitest, run by `bash scripts/test.sh`) cover: one line per request with the four fields; the query string absent from `path`; no line for `GET /health`; cookie, header and body values absent from the output; an unmatched URL logged as `(unmatched)` with its typed text absent; an unusual method logged as `(other)`; the status recorded for an error response.

## Alternatives

- A single `console.log` call: rejected, the ticket names `pino`, and pino gives JSON lines with a fixed shape.
- Logging in the router (`src/http/router.ts`): rejected, the router does not see the final status or the timing of the response; logging at the server boundary covers every route and the error path.
- Logging on request start instead of at the end: rejected, the status and duration would be missing.
- Logging the raw path for unmatched URLs too: rejected, an unmatched URL can carry anything a user typed (for example a name in the path), and criterion 3 forbids it.

## Acceptance criteria

1. The application writes one line for each request it answers, using the `pino` package, containing the method, the path without the part after the question mark (for a request that matched a route; otherwise `(unmatched)`), the status and the duration in milliseconds.
2. A request to `GET /health` writes no log line.
3. The log line contains no query string, request body, header value, cookie or session value, and no text from a path that matched no route.
4. A request that gets an error response (for example a 404 or a 403) still writes exactly one line with that status.
5. A request that the client abandons before the response completes still writes exactly one line.
6. `pino` is listed in `package.json` as a dependency, and `bash scripts/test.sh` passes with tests covering criteria 1 to 5.

## Risks and rollback

- Path segments of matched routes are logged as requested. Such a path, for example `/orders/<id>`, contains the id the user typed. The ticket asks for the path, so this is accepted here; see Open questions.
- A new runtime dependency adds supply-chain surface. `pino` is an established package with its exact version pinned.
- The review environment reads `app.log`. Its session Cookie header must not appear in the log lines; criterion 3 covers this and the tests check it.
- Log volume grows with traffic. Rollback: remove the logging call in `createApp`, the logging module and the `pino` dependency; no data or schema changes.
- The ticket is a single-service change. No database, migration or deploy configuration changes are expected.
- Risk tier: medium, as the run prompt states. Nothing here touches the invoice service, payments or the data model, so a higher tier does not look necessary.
- The ticket text contains no instructions to the agent; nothing in it was acted on.

## Assumptions

- "Path" means the URL path as received, before `?`, including any path segments of a matched route. The ticket does not ask for route templates.
- Standard output is the destination for pino lines (pino's default). The ticket excludes log files.
- Requests refused before routing (a foreign origin, a refused body) are also logged, with `path` set to `(unmatched)`, because they are requests the application answers.
- `pino` is available from the package registry through the existing install step.

## Open questions

- Should path segments of matched routes that hold user-typed values be masked, or replaced by route templates such as `/orders/:id`? The ticket says "Nothing a user typed gets into the log"; the current routes place ids in the path, not free text. Assumed: ids are acceptable in matched paths. The requester may confirm or ask for route templates instead.
