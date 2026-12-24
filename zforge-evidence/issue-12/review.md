# Review of issue-12

## Spec compliance

- AC1: `docs/api.md` has `## Errors` with the error body `{ "error": { "code", "message" } }`. Passed.
- AC2: all 17 codes appear once in the table. Reading: the example body above the table (`wrong_status`) is an illustration of the error body, not a listing, so that code is listed once in the table. Passed.
- AC3: each HTTP status matches the value the code is thrown with (grep of `src/`):
  - 400 `invalid_input` (`src/http/errors.ts`, `src/http/body.ts`, `src/http/input.ts`, `src/customers/store.ts`, `src/products/routes.ts`)
  - 413 `too_large` (`src/http/body.ts`)
  - 403 `foreign_origin` (`src/app.ts`)
  - 404 `not_found` (`src/http/errors.ts`, `src/orders/store.ts`, `src/invoices/store.ts`, `src/customers/routes.ts`)
  - 409 `code_taken`, `wrong_status`, `no_lines`, `not_draft`, `invoiced`, `not_enough_stock`, `already_invoiced`, `already_paid`, `payment_declined` (`src/products/store.ts`, `src/orders/store.ts`, `src/invoices/store.ts`)
  - 502 `invoice_service_unavailable` (`src/invoices/service.ts`), `totals_differ` and `payment_failed` (`src/invoices/store.ts`)
  - 500 `internal_error` (`src/app.ts`)

  Passed.
- AC4: every call in the table is written in full as `METHOD /path`. Before this stage the rows `invalid_input`, `too_large`, `foreign_origin` and `internal_error` said "every call" or "every POST". Those rows now name the calls: the nine `POST /api/` calls for the first three, and the twelve `/api/` calls for `internal_error`. Passed.
- AC5: the `not_found` row covers missing records, unknown paths, wrong methods and invalid `:id`, and says that for a `POST` the origin and body checks run first. Passed.
- AC6: the only source change is `docs/api.md`. The other files added on this branch are the workflow's `zforge-evidence/issue-12/` files. Passed.
- AC7: the existing text is unchanged; the diff only adds lines to the new section. Passed.
- AC8: `bash scripts/test.sh` exit 0, 131 tests passed; `npm run build` exit 0. Passed.

## Calls column and persistence (checked against routes and transactions)

- Each `not_found` call reaches a `notFound` throw: `POST /api/orders` reaches `Customer` (`src/orders/store.ts:87`); `POST /api/orders/:id/lines` reaches `Order` (`lockOrder`, `:94`) or `Product` (`:108`); `place`, `cancel` and `ship` reach `Order` through `checkMove`; `POST /api/orders/:id/invoice` reaches `Order` through `getOrder` (`:68`); `POST /api/invoices/:id/pay` reaches `Invoice` (`src/invoices/store.ts:131`). The `/api/` routes in `src/orders/routes.ts`, `src/invoices/routes.ts` and `src/products/routes.ts` match the table. The `notFound` in `src/customers/routes.ts` is for the HTML route `/customers/:id`, which is not in the API table.
- `wrong_status`, `no_lines`, `not_draft`, `invoiced`, `already_invoiced` and `already_paid` are each thrown from the calls the table lists.
- Persistence: `inTransaction` (`src/db/pool.ts`) commits when the work returns and rolls back when it throws, then releases the client. `payment_declined` and `payment_failed` are thrown after the commit (`src/invoices/store.ts:145-149`), so the attempt row stays recorded. `not_enough_stock` is thrown inside the ship transaction (`src/orders/store.ts:162`), so it rolls back and nothing is shipped. `totals_differ` and the invoice service errors are thrown before any transaction, so nothing is saved.
- Body: `readFields` (`src/http/body.ts`) treats an empty body as no fields. So `place`, `cancel` and `invoice` with no body do not return 400. A non-empty body that is not a JSON object is refused with 400 on any `/api/` POST, which is why `invalid_input` lists all nine POST calls.
- Limits: the body limit is `MAX_BODY_BYTES = 100 * 1024`, which is 102,400 bytes; the row now states that figure, not "100 kB" (the error message in `src/` says "100 kB", which the doc does not repeat). The `:id` bound is `MAX_ID = 2147483647` (`src/http/input.ts`), with the route regex `^[1-9]\d{0,9}$` (no leading zero, at most ten digits); the `not_found` row states both. The 5-second timeout (`TIMEOUT_MS = 5_000`) matches the table.

## Correctness and code quality

- No code under `src/` changed, so there is no code to review for correctness or style.
- Two wording defects were found and fixed in `docs/api.md`:
  - Commit `47bce27`: the category rows (`invalid_input`, `too_large`, `foreign_origin`, `internal_error`) said "every call" or "every POST" instead of naming the calls, and the `not_found` row did not say that the origin and body checks run first for a `POST`. The rows now name every call, and `invalid_input` covers any non-JSON body on the nine POST calls, not only the six that read fields.
  - Commit `a200784`: the body limit was given as "100 kB", which a reader may take as 100,000 bytes; it is now "102,400 bytes (100 × 1024)". The `not_found` row now states the `:id` bound: a positive whole number without a leading zero, at most 10 digits and at most 2147483647 (`MAX_ID`).

## Skills

- `/code-review` (low): the forked run could not read `git diff` (permission denied in don't-ask mode), so it reported no findings and checked nothing. This review was done by reading the diff and the sources above instead.
- `/simplify`: not run. The change is docs only and there is no code to simplify.
- `/security-review`: not run. The tier is low, so it is not required, and `security.md` is not written.

## Route inventory

`src/` was searched for every `'/api/` path (Grep). The only `/api/` routes are the 12 calls in the `internal_error` row (GET and POST of `/api/products`, `/api/customers` and `/api/orders`, `POST /api/orders/:id/lines`, the three order actions, `POST /api/orders/:id/invoice` and `POST /api/invoices/:id/pay`). `src/web/overview.ts` defines no `/api/` path. So the table has no call missing.

## PR template

No pull-request template exists. The exact paths `.github/PULL_REQUEST_TEMPLATE.md`, `.github/pull_request_template.md`, `PULL_REQUEST_TEMPLATE.md` and `docs/PULL_REQUEST_TEMPLATE.md` were not found. A case-insensitive search of the repository for `*template*` names matched only two files in `.venv` (a pygments lexer), and `.github/` lists only CODEOWNERS, ISSUE_TEMPLATE and the workflows. So no `## Project template` section is written.

## Findings

No open findings. Both findings (the `docs/api.md` wording, in commits `47bce27` and `a200784`) are fixed and committed.
