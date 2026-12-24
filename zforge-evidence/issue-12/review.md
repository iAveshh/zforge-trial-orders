# Review of issue-12 (verify stage)

Reviewed: `git diff origin/main...HEAD` (the change is `docs/api.md` only; the other files under `zforge-evidence/issue-12/` are workflow evidence).

## Spec compliance

- AC1: `## Errors` section added after `## Invoices`, shows `{ "error": { "code", "message" } }`. Met.
- AC2: all 17 codes listed once each (`invalid_input`, `too_large`, `foreign_origin`, `not_found`, `code_taken`, `wrong_status`, `no_lines`, `not_draft`, `invoiced`, `not_enough_stock`, `already_invoiced`, `already_paid`, `payment_declined`, `invoice_service_unavailable`, `totals_differ`, `payment_failed`, `internal_error`). Met.
- AC3: each HTTP status matches the source: 400 `invalid_input` (`src/http/errors.ts:12`), 413 `too_large` (`src/http/body.ts:15`), 403 `foreign_origin` (`src/app.ts:121`), 404 `not_found` (`src/http/errors.ts:13`), 409 codes (`src/http/errors.ts:14`, `src/orders/store.ts`, `src/invoices/store.ts`, `src/products/store.ts`), 502 `invoice_service_unavailable` (`src/invoices/service.ts:19`), 502 `totals_differ` (`src/invoices/store.ts:71`), 502 `payment_failed` (`src/invoices/store.ts:148`), 500 `internal_error` (`src/app.ts:100`). Met.
- AC4: calls written as `METHOD /path`. Checked the rows against the routes (`src/*/routes.ts`); `GET /api/orders` and `GET /api/orders.csv` do not return a listed code except `internal_error`, which is listed. Met.
- AC5: `not_found` row names the missing-record calls and says that an unknown path, a wrong method and an invalid `:id` also return it (`src/http/router.ts:30-47`, `src/app.ts:124`). The row also notes the origin and body checks run first for a `POST`, which matches `src/app.ts:120-124`. Met.
- AC6: only `docs/api.md` changed in code; no file under `src/`, `test/`, `zforge.yaml` or `.zforge/`. Met.
- AC7: the diff against `origin/main` adds 28 lines to `docs/api.md` and removes none. Met.
- AC8: `bash scripts/test.sh` exits 0 (typecheck, 16 files, 178 tests passed); `npm run build` exits 0. Met (see `test-result.json`).

## Correctness and quality

- Table values checked against the source: body limit 102,400 bytes (`MAX_BODY_BYTES`), invoice-service timeout 5 s (`src/invoices/service.ts:4`), id limit 2,147,483,647 (`MAX_ID`, `src/http/input.ts:6`), `q` parameter limit (200, `src/products/routes.ts:27`). All match.
- The `GET /api/orders` `sort` parameter falls back to `date` for unknown values (`src/orders/sort.ts:14-19`), so it returns no error and the docs need not list one.
- No dead code, no unrelated changes, no code changes needed.

## Findings

None. No code or documentation change was needed, so nothing was fixed and no commit was made in this stage. No open findings.
