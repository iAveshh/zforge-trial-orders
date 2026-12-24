# Review of issue-12 (verify stage)

Reviewed the change by reading `git diff origin/main...HEAD -- docs/api.md` and the sources it documents. `/code-review` and `/simplify` were not run: the change is docs only.

## Spec compliance

- AC1: `docs/api.md` has `## Errors` with the error body `{ "error": { "code", "message" } }`. Passed.
- AC2: the table lists the 17 codes once each. The `wrong_status` in the example body is an illustration, not a listing. Passed.
- AC3: each status matches its throw site: 400 `invalid_input` (`src/http/errors.ts`, `src/http/body.ts`, `src/http/input.ts`); 413 `too_large` (`src/http/body.ts`); 403 `foreign_origin` (`src/app.ts`); 404 `not_found` (`src/http/errors.ts`, `src/orders/store.ts`, `src/invoices/store.ts`, `src/customers/routes.ts`); 409 codes (`src/products/store.ts`, `src/orders/store.ts`, `src/invoices/store.ts`); 502 `invoice_service_unavailable` (`src/invoices/service.ts`), `totals_differ` and `payment_failed` (`src/invoices/store.ts`); 500 `internal_error` (`src/app.ts`). Passed.
- AC4: every call is written in full as `METHOD /path`. Passed after the fix below.
- AC5: the `not_found` row covers missing records, unknown paths, wrong methods and invalid `:id` (`src/http/router.ts`, `src/http/input.ts`), and says that a `POST`'s origin and body checks run first. Passed.
- AC6: the only product file changed is `docs/api.md`. The other files on the branch are `zforge-evidence/issue-12/`. Passed.
- AC7: the diff adds lines to the new section and removes none. Passed.
- AC8: `bash scripts/test.sh` exit 0 (typecheck and tests, all passed) and `npm run build` exit 0, both run in this stage. Passed.

## Routes

- A search of `src/` for `/api/` (without the quote) gives every `/api/` route: `GET` and `POST` of `/api/products`, `GET` and `POST` of `/api/customers`, `GET` and `POST` of `/api/orders`, `GET /api/orders.csv`, `POST /api/orders/:id/lines`, `POST /api/orders/:id/invoice`, `POST /api/invoices/:id/pay`. The `place`, `cancel` and `ship` actions are built from the `action()` helper at `src/orders/routes.ts:37-39` (`/api/orders/:id/${name}`), so they are in the table.

## Bounds (read at their definitions)

- Body limit: `MAX_BODY_BYTES = 100 * 1024` (`src/http/body.ts:5`), that is 102,400 bytes. Matches the table.
- `:id`: regex `^[1-9]\d{0,9}$` and `MAX_ID = 2_147_483_647` (`src/http/router.ts:40`, `src/http/input.ts:6`). Matches the `not_found` row.
- Invoice service timeout: `TIMEOUT_MS = 5_000` (`src/invoices/service.ts:4`). Matches the 5-second wording.
- Email rule: `^[^\s@]+@[^\s@]+$` (`src/customers/store.ts:24`), "must look like an address". Matches.
- `GET /api/orders.csv` is an `/api/` route, so `failure()` in `src/app.ts` answers it with the JSON error body and it can return `internal_error`. It was missing from that row and is fixed in commit `d85e147`.

## Correctness

- The `Calls` column for `not_found`, `wrong_status`, `not_draft`, `no_lines`, `invoiced`, `not_enough_stock`, `already_invoiced`, `already_paid`, `payment_declined`, `payment_failed` and `totals_differ` matches the throws in `src/orders/store.ts` and `src/invoices/store.ts`.
- Persistence statements match `inTransaction` in `src/db/pool.ts`: `payment_declined` and `payment_failed` are thrown after the commit, `not_enough_stock` inside the rolled-back ship transaction, `totals_differ` and invoice service errors before any write.

## Findings

1. Commit `47bce27` (fixed): the category rows (`invalid_input`, `too_large`, `foreign_origin`, `internal_error`) said "every call" or "every POST" instead of naming the calls, and the `not_found` row did not say that the origin and body checks run first for a `POST`. The rows now name every call.
2. Commit `a200784` (fixed): the body limit was given as "100 kB", which a reader may take as 100,000 bytes. It is now "102,400 bytes (100 × 1024)", and the `not_found` row states the `:id` bound.
3. Commit `d85e147` (fixed in this stage): the `internal_error` row omitted `GET /api/orders.csv`. Added to the row. Tests and build were run again before the commit.

No open findings.

## Skills

- `/code-review`, `/simplify`, `/security-review`: not run. The change is docs only and the tier is low.

## Test run in this stage

- `bash scripts/test.sh` and `npm run build` were both run in this stage with exit 0. The run here had 16 test files and 178 tests, against 13 files and 131 tests in the workflow's recorded run. This branch does not change any file under `test/` (the branch diff lists only `docs/api.md` and evidence files). The three test files `test/health.test.ts`, `test/orders-csv.test.ts` and `test/products-search.test.ts` exist in the tree but do not appear in the recorded `test-output.txt`, which explains the difference in count. The recorded run was not re-examined for why it omitted them. The workflow reruns the tests after this stage.

## PR template

No pull-request template exists: a case-insensitive search of the repository root, `.github/` and `docs/` found none. So no `## Project template` section is needed.
