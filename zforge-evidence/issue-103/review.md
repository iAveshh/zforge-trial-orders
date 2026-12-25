# Review of issue-103 (request log), verify stage

Reviewed `git diff main` by reading the source changes (src/app.ts, src/http/request-log.ts, package.json, test/helpers/app.ts) and the test names in the test output, against spec.md. Reviewed the six merged specs (issue-88, issue-90, issue-96, issue-101, issue-102, issue-106) for clashes.

## Spec compliance

- AC1 (one line per answered request with method, path without query, status, whole-millisecond duration): met. The line is written once on the response `close` event in `src/app.ts`; `formatRequestLine` rounds `ms` with `Math.round`.
- AC2 (no line for GET /health): met. The `close` handler returns early for GET and `/health`.
- AC3 (no query string, body, header, cookie, session value or unmatched text): met. The line holds only the four fields; matched paths hold no free text because `:id` only matches a positive whole number.
- AC4 (error responses logged once with their status): met. Logging is on `close`, so every response path writes one line.
- AC5 (client abandons the request, one line): met. `close` also fires on abort; the test "logs a client that aborts mid-request exactly once" passed.
- AC6 (refused requests logged once with the matched path or `(unmatched)`): met. `findRoute` now runs once before the origin, body and session checks, and its result decides the logged path. The later lookup is removed, and the not-found branch uses `found` as before.
- AC7 (pino pinned to one exact version, lock file records it, PR names the version and its Node `>=22` compatibility, tests cover AC1 to AC6): partly met. `pino` 10.4.0 is pinned in package.json with no `^` or `~`. The lock file pin was read by hand; its integrity values were not checked against the registry, which was unreachable. The installed pino package declares no `engines` field, so the Node `>=22` compatibility is not verified. This is stated in pr.md.

## Clashes with changes merged since the last verify

- issue-101 (moves `orderTotals`, `lineNetCents`, `lineTaxCents`, `Totals`, `PricedLine` to `src/pricing/totals.ts`): no clash. This change does not touch pricing code.
- issue-102 (empty orders cost nothing in `orderTotals`): no clash. This change does not touch pricing code.
- issue-106 (removes `shortCode` from `src/shared/text.ts`): no clash. No shared name.
- issue-88 (city column on `/orders`), issue-90 (lines column on `/orders`), issue-96 (discount code column and migration 017): no clash. They change the orders page, the orders store and the order input. This change touches none of those files, and adds no migration. The request log does not use `ordersPage`, `ListedOrder` or `OrderSummary`.
- Shared names: `logRequest`, `createRequestLogger`, `formatRequestLine`, `silent` do not appear in any of the six specs. The test helper change (`logger: silent` ahead of the caller's options) does not conflict with any spec.
- Layout: the new `logger` option sits in `AppOptions` next to `pool` and `invoiceServiceUrl`. No conflict.

## Correctness and code quality

- The `findRoute` move is a pure lookup, so routing and refusals are unchanged. The test run passed: `bash scripts/test.sh` exited 0, and `npm run build` exited 0.
- The test helper passes a silent logger ahead of the caller's options, so a test-supplied logger wins.
- No dead code found. No unrelated changes found in the source diff.
- The `base: null` option removes pid and hostname from each line, so a line holds only the four spec fields plus pino's envelope.

## Findings

No new findings. Nothing was fixed in this run, and nothing is left open.

## Not verified

- Node `>=22` compatibility of pino 10.4.0 (AC7). Not checked against the registry or the package metadata.
- The `sha512` integrity values in `package-lock.json` for pino and its dependencies. `npm ci` in CI is the first check.
- A live server run with real traffic and its output on standard output. Only the automated tests were run.
