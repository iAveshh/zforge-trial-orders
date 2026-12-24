# Plan: describe the order API errors in the docs (issue-12)

Tier: low. Tasks: 2. Only `docs/api.md` changes. Spec: `zforge-evidence/issue-12/spec.md`.

This is a documentation-only change. No automated test checks the text of `docs/api.md`, so the existing suite is a regression guard and the table is checked by reading it against the source (task 2).

Project commands used by this plan: `bash scripts/install.sh` (only if dependencies are missing), `bash scripts/test.sh` (stack.testCommand), `npm run build` (stack.buildCommand). No other project command is used.

## Task 1: add the `## Errors` section to docs/api.md

**Files:** Modify `docs/api.md` (add a section after `## Invoices`; keep all existing text unchanged).

**Failing check first:** Read `docs/api.md`. Before the edit it has no `## Errors` heading, so acceptance criterion 1 (spec) is not met. Confirm this by reading the file.

**Implementation:** Append after the last line of the `## Invoices` section (after the paragraph that starts with `` `POST /api/invoices/:id/pay` ``) a new section containing:

1. `## Errors`, then a sentence saying every failing `/api/` call answers with its HTTP status and this body:

   ```json
   { "error": { "code": "wrong_status", "message": "An order that is draft cannot become shipped" } }
   ```

2. A table with the columns `Code | Status | When it happens | Calls`, one row per code, exactly these 17 rows, each code appearing once:

   | Code | Status | When it happens | Calls |
   |---|---|---|---|
   | `invalid_input` | 400 | The body is not JSON or not a JSON object, or a field is missing, not of the right type, too long or out of range. Customer email must look like an address. | every call with a body |
   | `too_large` | 413 | The body is over 100 kB. | every `POST` |
   | `foreign_origin` | 403 | The `Origin` header names another site, or is not a valid URL. | every `POST` |
   | `not_found` | 404 | The customer, product, order or invoice named does not exist. Also when the path does not exist, the method is wrong, or the `:id` is not a positive whole number (any call). | `POST /api/orders` (customer), `POST /api/orders/:id/lines` (order or product), `POST /api/orders/:id/place` (order), `POST /api/orders/:id/cancel` (order), `POST /api/orders/:id/ship` (order), `POST /api/orders/:id/invoice` (order), `POST /api/invoices/:id/pay` (invoice) |
   | `code_taken` | 409 | Another product already has the code. | `POST /api/products` |
   | `wrong_status` | 409 | The order cannot move to the new status, or the order is not placed or shipped when it is invoiced. | `POST /api/orders/:id/place`, `POST /api/orders/:id/cancel`, `POST /api/orders/:id/ship`, `POST /api/orders/:id/invoice` |
   | `no_lines` | 409 | The order has no lines. | `POST /api/orders/:id/place` |
   | `not_draft` | 409 | Lines are added to an order that is not a draft. | `POST /api/orders/:id/lines` |
   | `invoiced` | 409 | The order has an invoice, so it cannot be cancelled. | `POST /api/orders/:id/cancel` |
   | `not_enough_stock` | 409 | Stock of a product is less than the order needs. Nothing is shipped. | `POST /api/orders/:id/ship` |
   | `already_invoiced` | 409 | The order already has an invoice. | `POST /api/orders/:id/invoice` |
   | `already_paid` | 409 | The invoice is already paid. | `POST /api/invoices/:id/pay` |
   | `payment_declined` | 409 | The card was declined. The attempt is still recorded as declined. | `POST /api/invoices/:id/pay` |
   | `invoice_service_unavailable` | 502 | The invoice service did not answer within 5 seconds, answered with an error, or sent an answer that cannot be read. Nothing is saved. | `POST /api/orders/:id/invoice` |
   | `totals_differ` | 502 | The invoice service computed other totals. Nothing is saved. | `POST /api/orders/:id/invoice` |
   | `payment_failed` | 502 | The payment provider failed. Nothing is paid. The attempt is still recorded with status `error`. | `POST /api/invoices/:id/pay` |
   | `internal_error` | 500 | Any other failure. | every call |

3. The `not_found` row names the calls for a missing record, and the text says in the same row that a path that does not exist, a wrong method or a non-positive-integer `:id` also returns it. Each call is written in full as `METHOD /path`.

**Test:** Not applicable to content; covered by task 2.

**Commit message:** `Describe the order API errors in docs/api.md (issue-12)`

## Task 2: check the table against the source and run the checks

**Files:** Read only (`docs/api.md`, and the throwing code: `src/http/errors.ts`, `src/app.ts`, `src/http/body.ts`, `src/http/router.ts`, `src/http/input.ts`, `src/orders/store.ts`, `src/invoices/store.ts`, `src/invoices/service.ts`, `src/products/store.ts`). No source file is edited.

**Steps:**
1. For each of the 17 codes, confirm the HTTP status in the table equals the status the code is thrown with (grep `src/` for the code string). Expected: 400 `invalid_input`, 413 `too_large`, 403 `foreign_origin`, 404 `not_found`, 409 `code_taken`/`wrong_status`/`no_lines`/`not_draft`/`invoiced`/`not_enough_stock`/`already_invoiced`/`already_paid`/`payment_declined`, 502 `invoice_service_unavailable`/`totals_differ`/`payment_failed`, 500 `internal_error`. Fix the docs (task 1 file only) if any differs.
2. Confirm each listed call exists in the routes (`src/*/routes.ts`) with that method and path.
3. Confirm the existing text of `docs/api.md` before `## Errors` is unchanged (diff against `git show HEAD:docs/api.md`, read only).
4. Run `bash scripts/test.sh`. Expected: exits 0. If it fails for a reason unrelated to docs, report it with the output; do not change `src/` or `test/`.
5. Run `npm run build`. Expected: passes.

**Commit message:** none beyond task 1 unless a status or call had to be corrected in step 1 or 2; then `Correct the error table in docs/api.md (issue-12)`.

## Acceptance criteria mapping

- Criterion 1 (`## Errors` with the error body): task 1.
- Criterion 2 (all 17 codes exactly once): task 1 table; checked in task 2.
- Criterion 3 (status, when, calls; statuses match `src/`): task 1; checked in task 2 step 1.
- Criterion 4 (calls written as `METHOD /path`): task 1; checked in task 2 step 2.
- Criterion 5 (`not_found` row wording): task 1 step 3.
- Criterion 6 (only `docs/api.md` changed): task 1; checked in task 2 with `git status`.
- Criterion 7 (existing text unchanged): task 2 step 3.
- Criterion 8 (`bash scripts/test.sh` passes): task 2 step 4.

## Order and green tree

Task 1 is docs only, so the tree stays green after it. Task 2 verifies and changes nothing unless a correction is needed.
