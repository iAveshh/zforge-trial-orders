# Plan: Read one warehouse over the API

## What the owner gets

The driver app can ask the API for one warehouse by its number and get its id, name and city. Admin and staff accounts can read it. Customer accounts are refused, and an unknown number gets the same "not found" answer as the warehouse page. The warehouse pages and the other warehouse calls do not change.

Three tasks, all small. The change is one read-only route and its documentation.

### Task 1: Staff and admins read one warehouse by its number

Tests first, then the route. The tests check the five cases from the spec: a known id for admin and staff (200 with `id`, `name`, `city`), an unknown id (404), a non-numeric id such as `abc` or `01` (404), a customer account (403), and a signed-out request (401).

- Create `test/warehouse-by-id.test.ts`. Use `startApp` from `test/helpers/app.ts` as `test/warehouses.test.ts` does. For a customer account, sign in the second account the way `test/returns-api.test.ts` does (its `own` client). For a staff account, create one the way `test/helpers/app.ts` creates its signed-in account. Use the `Main` warehouse id from `GET /api/warehouses` for the known id.
- Run: `bash scripts/test.sh`. Expected before the route exists: the new tests fail (the known-id test gets 404), and the rest of the suite still passes.
- Edit `src/warehouses/routes.ts`. Add one `GET` route with path `/api/warehouses/:id`, placed directly after the existing `GET /api/warehouses` route. Its handler calls `getWarehouse(pool, id)` from `src/warehouses/store.ts` and answers `{ json: warehouse }`. Do not set `customerAllowed`. Do not add any new error code.
- Run: `bash scripts/test.sh`. Expected: the new tests pass, and `test/access-gate.test.ts` still passes unchanged, because the customer route list does not gain this route.
- Commit message: `feat: read one warehouse over the API` with the trailer `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

Covers acceptance criteria 1, 2 and 3.

### Task 2: The API reference lists the new call and its errors

Documentation only, so the reference matches the route. Covers the spec's documentation rules.

- Edit `docs/api.md`. In the endpoint table that holds `GET /api/orders/:id` (the row beside it, same three columns: Call, Body, What it does), add a row for `GET /api/warehouses/:id`. Body is `none`. The text says it returns one warehouse with `id`, `name` and `city`, that an unknown or malformed id answers 404 `not_found`, and that admin and staff accounts may read it while customer accounts get 403 `not_allowed`.
- Edit the error table in `docs/api.md`: add `GET /api/warehouses/:id` to the `Calls` column of the `not_found` row (with the note `(warehouse)`), and to the `Calls` column of the `internal_error` row.
- Run: `bash scripts/test.sh`. Expected: all tests pass. There is no test of the docs, so also re-read the two edited rows to check the column count matches the other rows.
- Commit message: `docs: document GET /api/warehouses/:id` with the trailer `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.

### Task 3: The whole change builds and passes

- Run: `npm run build`. Expected: the build passes with no errors.
- Run: `bash scripts/test.sh`. Expected: every test passes, including the new file and `test/access-gate.test.ts`.
- No new commit is needed unless the build shows a problem; if it does, fix it in the task that caused it and re-run both commands.

Covers the rule that each task leaves the tree green.

## Notes for the build

- No database migration is needed. The next free migration number (024) is not used by this change.
- Do not add formatting steps; zforge formats the change's files.
- Do not change `zforge.yaml`, `.claude/**`, `.zforge/**` or `.github/workflows/**`.
- The tests run against the local database through the environment variables already set for `scripts/test.sh`; do not hard-code any value.
