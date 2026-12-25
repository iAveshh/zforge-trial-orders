# Review

## Scope

Diff of issue-103 against the commit before `ce7dce0` (the first issue-103 commit): `package.json`, `package-lock.json`, `src/app.ts`, `src/http/request-log.ts`, `test/helpers/app.ts`, `test/request-log.test.ts`, `test/request-logging.test.ts`. Includes the fix commit 7f298b6.

## Spec compliance

- AC1 (one line per answered request, four fields): `src/app.ts` writes one line on the response `close` event through `logRequest`; covered by `test/request-logging.test.ts` "writes one line per request with the four fields and no query string".
- AC2 (no line for `GET /health`): the early return in `src/app.ts`; covered by "writes no line for GET /health".
- AC3 (no query string, body, header, cookie or unmatched text): `formatRequestLine` in `src/http/request-log.ts` builds the line from four fields only; covered by "leaves the cookie, a header and the body out of the line" and "logs an unmatched URL as (unmatched) without its typed text".
- AC4 (error responses): covered by "logs an error response once with its status".
- AC5 (client abort): covered by "logs a client that aborts mid-request exactly once".
- AC6 (refusals before the handler): covered by the foreign-origin, oversized-body, wrong-type-body and no-session tests in `test/request-logging.test.ts`.
- AC7 (pino pinned, lock file, tests): `package.json` has `"pino": "10.4.0"` with no range operator; `package-lock.json` records 10.4.0 with its integrity hash. The suite passes.

The `findRoute` call moved earlier, before the session and origin checks, as the spec requires; the routing result is unchanged.

## Findings

| # | Finding | Resolution |
|---|---------|------------|
| 1 | `src/app.ts` logged `found.route.path`, the route pattern (`/api/orders/:id/lines`), not the real path. The spec (Design, Assumptions) and its Alternatives require the real path. Found by the pre-done reviewer. | Fixed in 7f298b6: the line now logs `path` when a route matched, and `(unmatched)` otherwise. Added "logs the real path of a matched route with an :id, not its pattern" (`POST /api/orders/123/lines` logs `/api/orders/123/lines`, and no `:id` appears). The suite passes (1316 tests) and `npm run build` passes. |
| 2 | Unused optional `destination` parameter in `createRequestLogger` | Open (nit). No caller passes it; it does not affect behaviour. |

## Correctness

- A matched path is logged as requested. An `:id` only matches a positive whole number (`findRoute`, up to `MAX_ID`), so no free text is logged from a matched path.
- `HEAD` requests have no route, so they log `HEAD` with `(unmatched)`; this matches the spec.
- The `close` handler reads `response.statusCode` at close time, as the spec requires.

## Verdict

Spec met after the fix in 7f298b6; tests and build pass; one nit left open.
