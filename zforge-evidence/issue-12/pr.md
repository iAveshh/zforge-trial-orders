# Document the order API errors

## Why

`docs/api.md` lists the API calls but not the errors they can return. Readers of the API had to read `src/` to learn the error codes, their HTTP status, when they happen and which call returns them.

## What changed

- `docs/api.md` has a new `## Errors` section after `## Invoices`. It shows the error body `{ "error": { "code", "message" } }` and a table with each of the 17 error codes, its HTTP status, when it happens and the calls that return it. Every call is written in full as `METHOD /path`.
- The `internal_error` row lists all 13 `/api/` calls, including `GET /api/orders.csv`. The `invalid_input` row includes `GET /api/products` for its `q` parameter.
- No source file changed. The existing text of `docs/api.md` is unchanged.

## How verified

Tests run in this verify stage: `bash scripts/test.sh` (type check and the test suite) and `npm run build`. Both passed with no errors.

Checks against the code, done by reading the sources:
- Each code's HTTP status was compared with the place that throws it in `src/`. All match.
- The route list was enumerated from the route definitions in `src/*/routes.ts` and `src/app.ts`: 13 `/api/` calls. Each Calls column was checked against the throw sites each handler reaches. All match.
- The `invoice_service_unavailable` row was checked in `src/invoices/service.ts`: a timeout, a network error, a non-OK status and an unreadable body all reach the same 502 code, and so does a malformed answer.
- The persistence claims were checked in `src/db/pool.ts`, `src/orders/store.ts` (`shipOrder`) and `src/invoices/store.ts`: a declined or errored payment is recorded before the error is returned, a stock shortage throws inside the transaction so it rolls back, and totals mismatches and service errors save nothing.
- The body limit (102,400 bytes), the 5-second invoice service timeout and the `:id` bound were read at their definitions in `src/`. All match the text.

Manual checks: the AI review's end-to-end run (`zforge-evidence/issue-12/review-e2e.md`) sent HTTP requests to the running app and confirmed the statuses of a foreign origin, a non-JSON body, a missing order and a wrong method. The `GET /api/products?q=%00` case rests on `src/http/input.ts:19-20`, since the review's `review http` command was not rerun in this stage. The 413 row was checked by reading `src/http/body.ts` only.

Not verified: the rendered Markdown on GitHub was not viewed.

- AC1: manual check: `docs/api.md` section `## Errors` shows the error body - passed
- AC2: manual check: `docs/api.md` table lists all 17 codes once each (the example body above the table shows `wrong_status` as an illustration, not a listing) - passed
- AC3: manual check: each code's status matches the throw site in `src/` - passed
- AC4: manual check: every call in the table is written in full as `METHOD /path`, and each Calls column matches the route list - passed
- AC5: manual check: the `not_found` row covers missing records, unknown paths, wrong methods and invalid `:id` - passed
- AC6: manual check: the only code file changed is `docs/api.md`; `src/`, `test/`, `zforge.yaml` and `.zforge/` are unchanged on the branch - passed
- AC7: manual check: the `docs/api.md` diff only adds lines - passed
- AC8: `bash scripts/test.sh` and `npm run build` - passed

## Risk and rollback

Documentation only. The table can drift from the code when a later change adds or renames a code or a call. Rollback: revert the commits on this branch that change `docs/api.md`.

## Out of scope

Changes to the API, its routes, bodies or status codes; the HTML pages and form routes; the error handling code in `src/`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
