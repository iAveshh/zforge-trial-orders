# Document the order API errors

## Why

`docs/api.md` lists the API calls but not the errors they can return. Readers of the API had to read `src/` to learn the error codes, their HTTP status, when they happen and which call returns them.

## What changed

- `docs/api.md` has a new `## Errors` section after `## Invoices`. It shows the error body `{ "error": { "code", "message" } }` and a table with each of the 17 error codes, its HTTP status, when it happens and the calls that return it. Every call is written in full as `METHOD /path`.
- The `internal_error` row lists every `/api/` call, including `GET /api/orders.csv`.
- No source file changed. The existing text of `docs/api.md` is unchanged.

## How verified

Tests run: `bash scripts/test.sh` (type check and the test suite) and `npm run build`. Both exit 0 after the last docs change.

Checks against the code, done by reading the sources:
- Each code's HTTP status was compared with the place that throws it in `src/`. All match.
- Each call in the `Calls` column was traced to the throw it reaches, and every `/api/` route in `src/` is listed. All match.
- Persistence claims were checked against the transactions in `src/db/pool.ts`: declined and error payments are recorded before the error, a stock shortage rolls back, and totals mismatches and service errors save nothing.
- The body limit, the `:id` bound, the 5-second invoice service timeout and the email rule were read at their definitions in `src/`. All match the text.

Manual checks: none beyond the above.

Not verified: the rendered Markdown on GitHub was not viewed.

- AC1: manual check: `docs/api.md` section `## Errors` shows the error body - passed
- AC2: manual check: `docs/api.md` table lists all 17 codes once each (the example body above the table shows `wrong_status` as an illustration, not a listing) - passed
- AC3: manual check: each code's status and calls match the throw sites in `src/` - passed
- AC4: manual check: every call in the table is written in full as `METHOD /path` - passed
- AC5: manual check: the `not_found` row covers missing records, unknown paths, wrong methods and invalid `:id`, and the order of the origin and body checks for a `POST` - passed
- AC6: manual check: the only product file changed is `docs/api.md`; `src/`, `test/`, `zforge.yaml` and `.zforge/` are unchanged on the branch - passed
- AC7: manual check: the `docs/api.md` diff only adds lines - passed
- AC8: `scripts/test.sh` run with `bash scripts/test.sh`, exit 0, and `npm run build`, exit 0 (manual check of the command results) - passed

## Risk and rollback

Documentation only. The table can drift from the code when a later change adds or renames a code or a call. Rollback: revert the commits on this branch that change `docs/api.md`.

## Out of scope

Changes to the API, its routes, bodies or status codes; the HTML pages and form routes; the error handling code in `src/`.
