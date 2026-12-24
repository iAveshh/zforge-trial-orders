# Document the order API errors

## Why

`docs/api.md` lists the API calls but not the errors they can return. Readers of the API had to read `src/` to learn the error codes, their HTTP status, when they happen and which call returns them.

## What changed

- `docs/api.md` has a new `## Errors` section after `## Invoices`. It shows the error body `{ "error": { "code", "message" } }` and a table with each of the 17 error codes, its HTTP status, when it happens and the calls that return it. Every call is written in full.
- No other source file changed. The existing text of `docs/api.md` is unchanged.

## How verified

Tests run: `bash scripts/test.sh` (type check and 131 tests in 13 files, exit 0) and `npm run build` (exit 0), both after the last docs change.

Checks against the code:
- Each code's HTTP status was compared with the place that throws it in `src/`. All match.
- Each call in the `Calls` column was traced to the throw it reaches (`src/orders/routes.ts`, `src/invoices/routes.ts`, `src/products/routes.ts`, `src/orders/store.ts`, `src/invoices/store.ts`). All match.
- Persistence claims were checked against the transactions in `src/db/pool.ts`: declined and error payments are recorded before the error, a stock shortage rolls back, and totals mismatches and service errors save nothing.
- The `not_found` row was checked against `findRoute` in `src/http/router.ts` and the origin and body checks in `src/app.ts`.
- The body rules were checked in `src/http/body.ts`.
- The body limit (102,400 bytes, `100 * 1024`), the `:id` bound (2147483647, `src/http/input.ts`) and the 5-second invoice service timeout were checked against `src/http/body.ts`, `src/http/router.ts`, `src/http/input.ts` and `src/invoices/service.ts`.

Manual checks: none beyond the above.

Not verified: the rendered Markdown on GitHub was not viewed.

- AC1: `docs/api.md` section `## Errors` shows the error body - passed
- AC2: `docs/api.md` table lists all 17 codes once each (the example body above the table shows `wrong_status` as an illustration, not a listing) - passed
- AC3: `docs/api.md` table gives status, when and calls per code; statuses and calls match `src/` - passed
- AC4: `docs/api.md` table writes every call in full as `METHOD /path`, with no category rows - passed
- AC5: `docs/api.md` `not_found` row covers missing records, unknown paths, wrong methods and invalid `:id`, and the precedence of the origin and body checks - passed
- AC6: `git diff origin/main..HEAD` shows only `docs/api.md` changed under `docs/`, `src/` and `test/`; the other files on the branch are the workflow's `zforge-evidence/issue-12/` files, which AC6 does not count as changes to the product - passed
- AC7: `docs/api.md` diff only adds lines to the new section - passed
- AC8: `bash scripts/test.sh` exit 0, 131 tests passed; `npm run build` exit 0 - passed

## Risk and rollback

Documentation only. The table can drift from the code if a later change adds or renames a code or a call. Rollback: revert every commit on the branch that changes `docs/api.md`: `47bce27` (names every call) and `a200784` (exact limits), together with `00f5a36`, the first commit that added the section.

## Out of scope

Changes to the API, its routes, bodies or status codes; the HTML pages and form routes; the error handling code in `src/`.
