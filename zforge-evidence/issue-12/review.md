# Review: issue-12 (verify stage)

## Spec compliance

- AC1: `docs/api.md` has `## Errors` with the error body `{ "error": { "code", "message" } }` (src/app.ts:98-104 builds it). Met.
- AC2: the table lists 17 codes, each once: invalid_input, too_large, foreign_origin, not_found, code_taken, wrong_status, no_lines, not_draft, invoiced, not_enough_stock, already_invoiced, already_paid, payment_declined, invoice_service_unavailable, totals_differ, payment_failed, internal_error. Met.
- AC3: each status matches the throw site: 400 `invalid` (src/http/errors.ts:12), 404 `notFound` (errors.ts:13), 409 `conflict` (errors.ts:14), 413 (src/http/body.ts:15), 403 (src/app.ts:121), 502 `invoice_service_unavailable` (src/invoices/service.ts:19), 502 `totals_differ` (src/invoices/store.ts:71), 502 `payment_failed` (src/invoices/store.ts:148), 500 `internal_error` (src/app.ts:100). Met.
- AC4: every call is written as `METHOD /path`. The calls in each Calls column were checked against the route list, below. Met.
- AC5: the `not_found` row covers missing records (src/orders/store.ts:111, 118, 132, 92; src/invoices/store.ts:34, 131). It also covers a missing path, a wrong method and an invalid `:id` (src/http/router.ts:40, src/http/input.ts:6). Met.
- AC6: only `docs/api.md` changed in code (zforge-work/changed-files.txt). Met.
- AC7: the existing text is unchanged; the diff is one hunk, `@@ -76,3 +76,31 @@`, of added lines only. Met.
- AC8: `bash scripts/test.sh` and `npm run build` were run again in this verify stage, after the table correction in da2533f, and both passed with no errors (16 test files and 178 tests passed). The workflow's zforge-evidence/issue-12/test-result.json (exit 0) is from an earlier run. Met.

## Calls checked against the code

The `/api/` routes, from the route definitions (src/*/routes.ts, src/app.ts): 13 in total. GET: `/api/products`, `/api/customers`, `/api/orders`, `/api/orders.csv`. POST: `/api/products`, `/api/customers`, `/api/orders`, `/api/orders/:id/lines`, `/api/orders/:id/{place,cancel,ship,invoice}`, `/api/invoices/:id/pay`.

- `internal_error` lists all 13. Any non-AppError failure reaches src/app.ts:100. Complete.
- `too_large`, `foreign_origin` and `invalid_input` for a body: every POST reads its body (src/app.ts:120-122), so these apply to all POST calls. GET calls read no body.
- `invalid_input` for GET: `GET /api/products` reads `q` (src/products/routes.ts:27, 80). Listed. No other GET reads input.
- `not_found` for a lookup: no GET under `/api/` takes an `:id`, so the POST list is complete. Each listed POST throws notFound at the lookup named (customer: orders/store.ts:111; order: orders/store.ts:92, 118; product: orders/store.ts:132; invoice: invoices/store.ts:34, 131).
- `wrong_status`: place, cancel and ship through `checkMove` (orders/store.ts:139), invoice through `checkCanInvoice` (invoices/store.ts:77).
- `no_lines` (orders/store.ts:145, place), `not_draft` (:125, lines), `invoiced` (:161, cancel), `not_enough_stock` (:186, ship), `already_invoiced` (invoices/store.ts:79, invoice), `already_paid` (:132, pay), `payment_declined` (:146, pay), `payment_failed` (:148, pay), `totals_differ` (:71, invoice), `invoice_service_unavailable` (service.ts:19, invoice), `code_taken` (products/store.ts:59, POST /api/products). All match the Calls column.

## Persistence claims

- Stock shortage (`not_enough_stock`): `inTransaction` rolls back when the work throws (src/db/pool.ts:22-37). Nothing is shipped. Matches.
- Declined payment: the payment row is inserted, the transaction commits, then the error is thrown (src/invoices/store.ts:134-146). Matches "still recorded as declined".
- Payment provider error: the row is recorded with status `error`, the invoice is not updated, and the error is thrown after commit (store.ts:147-148). Matches.
- Totals differ and service errors: thrown before the transaction (store.ts:87, 71). Nothing is saved. Matches.
- Invoice timeout: `TIMEOUT_MS = 5_000` (src/invoices/service.ts:4, 28). Matches.
- `invoice_service_unavailable`: a timeout, a network error, a non-OK status or an unreadable body is caught and thrown as `unavailable()` (src/invoices/service.ts:23-35); a malformed answer is thrown as `unavailable()` directly (service.ts:43). All three triggers give 502 with this code. Matches.

## Earlier AI review findings

- f-1 (GET /api/products missing from the `invalid_input` row): fixed. The current table lists `GET /api/products`, and the call is confirmed above. The FAIL in `review-e2e.md` (row 1) was recorded before this correction and is no longer current. ai-review.json still shows f-1 as open because that record predates the fix.
- f-2 (pr.md claimed every call was traced and matched, while one was missing): the pr.md text was rewritten in this stage. Its claims now match the checks above.

## Code quality

- Docs only. No dead code and no unrelated changes. The table follows the Orders and Invoices table style.

## Findings

None open. Nothing was changed in this stage, so no commit was needed.
