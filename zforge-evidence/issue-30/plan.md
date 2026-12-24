# Plan: credit note (issue-30, #30)

Spec: `zforge-evidence/issue-30/spec.md` (approved). Tier: medium. Branch: `zforge/issue-30`.

Commands (only these project commands are used):
- Test: `bash scripts/test.sh` (type check, `npm test`, invoice service pytest)
- Build: `npm run build`
- Install: `bash scripts/install.sh`

Each task starts with a failing test, then the change, then `bash scripts/test.sh` passes. Tasks run in order; each leaves the tree green. Release order: the invoice service (task 2) is deployed before or with the app (tasks 3 and 4).

Acceptance criteria are numbered as in the spec. Coverage map:
- AC1, AC2, AC3, AC4, AC5, AC6, AC7, AC8, AC9, AC13, AC14: task 3 (and task 2 for AC4 and AC15)
- AC10, AC11, AC12: task 1
- AC15: task 2
- AC16: task 4

## Task 1: rename `state` to `condition` (AC10, AC11, AC12)

Files: `db/migrations/013_return_condition.sql` (new), `src/returns/input.ts`, `src/returns/store.ts`, `src/returns/routes.ts`, `test/returns-input.test.ts`, `test/returns-api.test.ts`, `test/returns-migration.test.ts`, `test/returns-refund.test.ts`, `test/returns-rules.test.ts`.

1. Failing tests first:
   - `test/returns-input.test.ts`: a body with `state: "damaged"` and no `condition` gives 400 `invalid_input`. A `condition` of `"lost"` gives 400 with the text "Condition must be unopened or damaged".
   - `test/returns-api.test.ts`: `POST /api/orders/:id/returns` with `condition` answers 201 with `condition` and no `state`. `GET /api/orders/:id/returns` and `POST /api/returns/:id/refund` answer with `condition` and no `state`.
   - `test/returns-migration.test.ts`: after migration 013 the column `returns.condition` exists and `returns.state` does not. Rows that existed before keep their values (`unopened`, `damaged`).
   - Update the `state` references in `test/returns-refund.test.ts` and `test/returns-rules.test.ts` to `condition`.
   - Expected before the change: `bash scripts/test.sh` fails on these tests.
2. Implementation:
   - `db/migrations/013_return_condition.sql`: `ALTER TABLE returns RENAME COLUMN state TO condition;`. No data is copied; the CHECK constraint follows the column.
   - `src/returns/input.ts`: `ReturnInput` has `condition: ReturnState`. `readReturn` reads `condition` only and throws `invalid('Condition must be unopened or damaged')`. `ReturnState` keeps its two values.
   - `src/returns/store.ts`: `ReturnAnswer.condition` replaces `state`. The SQL in `recordReturn`, `refundReturn` and `listReturns` uses `condition` (INSERT column, `r.condition` in the SELECTs, `AS "condition"`).
   - `src/returns/routes.ts`: `record` passes `condition`.
   - `db/migrations/005_returns.sql` is not edited; the rename is in 013.
3. Commit: `Rename return state to condition (migration 013)`.

Verify: `bash scripts/test.sh` passes.

## Task 2: invoice service accepts `title`, `show_shipping` and `before` (AC4, AC15)

Files: `invoice-service/totals.py`, `invoice-service/render.py`, `invoice-service/server.py`, `invoice-service/test_totals.py`, `invoice-service/test_server.py`.

1. Failing tests first:
   - `test_totals.py`: the spec's example, unit price 643, tax rate 2000. A first return of 1 piece (`before` 0) gives tax 129 and total 772 (643 + 129). A second return of 1 piece (`before` 1) gives tax 257 - 129 = 128 and total 771 (643 + 128). Assert those two totals.
   - `test_totals.py`: `before` absent or 0 gives the same totals as now.
   - `test_server.py`: `before` that is not a whole number of 0 or more (a string, a negative number, a bool, a float) gives 400 `invalid_input`. `title` that is not text gives 400. `show_shipping` that is not true or false gives 400.
   - `test_server.py`: with `show_shipping` false the HTML has no "Shipping" row; with `title` "Credit note" the `<title>` and `<h1>` are "Credit note". Without these fields the page is unchanged (the Shipping row and the title "Invoice ...").
   - Expected before the change: pytest fails on these tests.
2. Implementation:
   - `invoice-service/server.py` `read_invoice`: read `title` with `text(..., "title")` (default ""), `show_shipping` with `flag(..., "show_shipping")` (default True), and each line's `before` with `whole(...)` and a check that it is 0 or more (default 0). Return them in the invoice dict. `title` default "" keeps the invoice title "Invoice <number>".
   - `invoice-service/totals.py` `line_tax_cents(line)`: the tax is `round_half_up((before + quantity) * unit_price * rate / 10000) - round_half_up(before * unit_price * rate / 10000)`. `compute_totals` keeps the net (quantity times unit price) and the existing shape.
   - `invoice-service/render.py` `render_invoice`: the title is `invoice["title"]` if set, else "Invoice <number>". The Shipping row is printed only when `invoice["show_shipping"]` is true. The line tax in the table uses the same `before`-aware tax, so the rows and the totals agree.
3. Commit: `Invoice service: title, show_shipping and before on lines`.

Verify: `bash scripts/test.sh` passes.

## Task 3: the print route and the totals check (AC1 to AC3, AC5 to AC9, AC13, AC14)

Files: `src/invoices/service.ts`, `src/returns/store.ts`, `src/returns/print.ts` (new), `src/returns/routes.ts`, `test/returns-print.test.ts` (new).

1. Failing tests first in `test/returns-print.test.ts`, using a stub invoice service set up as the other invoice tests do (see `test/invoices.test.ts`):
   - `GET /returns/:id/print` answers 200 with an HTML page; title and heading "Credit note"; the customer name and address; each line with quantity, unit price, tax rate, tax and net; the total equals the return's `refundCents`; no Shipping row.
   - The request the stub receives has `title` "Credit note", `show_shipping` false, `shipping_cents` 0, no `number`, and `before` on each line.
   - AC5: two returns of a line of 2 pieces at 643 cents, 20% tax, one piece each. The first prints 772, the second 771.
   - AC6: a return that names one order line twice prints one row with the pieces added; the total equals `refundCents`.
   - AC7: when the stub answers a different net, tax or total, the answer is 502 `totals_differ` and no page. Test a really different total the same way.
   - AC8: when the stub is down, slow (timeout), answers with a non-2xx status, or answers without `net_cents`, `tax_cents`, `total_cents` or `html` (bad answer), the answer is 502 `invoice_service_unavailable`. Test each of these four cases.
   - AC9: an unknown `:id` and a malformed `:id` (for example `abc`) answer 404 `not_found`.
   - AC13: a print changes no stock, no refund, no order status (compare the rows before and after).
   - AC14: a return that is not refunded (no refund yet, invoice not paid) prints.
   - Expected before the change: the tests fail (404 or 500 for the route).
2. Implementation:
   - `src/invoices/service.ts`: `InvoiceRequest` gets optional `title?: string`, `show_shipping?: boolean`, and `before?: number` on each line. The JSON shape of the answer is unchanged.
   - `src/returns/store.ts`: add `getReturn(pool, id)` that loads the return (id, order id, condition, lines with quantity and the order line's price and tax rate) and throws `notFound('Return')` when it is missing. Malformed ids are rejected as the other `:id` routes do.
   - `src/returns/print.ts` (new): `creditNote(pool, invoiceServiceUrl, returnId)`.
     - One request line per order line of the return. A line named twice is merged into one line with the pieces added. `before` is the pieces of the same order line returned by earlier returns, counted as `listReturns` counts them.
     - Each request line: `description` (the product's), `quantity` (pieces this return brings back), `unit_price_cents`, `tax_rate`, `agreed_price: false`, `normal_price_cents: null`, `before`.
     - Own totals: net is pieces times unit price. Tax per line is `lineTaxCents({ quantity: before + quantity, unitPriceCents, taxRate }) - lineTaxCents({ quantity: before, unitPriceCents, taxRate })`, where `lineTaxCents` from `src/pricing/price.ts` takes a priced-line object (as `paidCents` in `src/returns/refund.ts` does). Import it and do not change `refund.ts`. Net plus tax must equal `returnRefundCents`.
     - Call `askInvoiceService(url, { title: 'Credit note', show_shipping: false, shipping_cents: 0, customer, lines })` with no `number`.
     - Compare the service's `netCents`, `taxCents` and `totalCents` with the own values. Any difference throws `new AppError(502, 'totals_differ', ...)` (from `src/http/errors.js`) and no page is returned.
     - Return the service's `html` as `Html`.
   - `src/returns/routes.ts`: new `GET /returns/:id/print` handler, the same pattern as `/invoices/:id/print` in `src/invoices/routes.ts`: `{ page: new Html(await creditNote(...)) }`.
   - The app does not write anything: no stock, refund or order status change.
3. Commit: `Credit note: GET /returns/:id/print through the invoice service`.

Verify: `bash scripts/test.sh` passes; `npm run build` passes.

## Task 4: docs (AC16)

Files: `docs/api.md`.

1. Check first: a Grep for `state` in the Returns section of `docs/api.md` shows the old field (this is the failing check).
2. Change: the Returns section uses `condition`; describe `GET /returns/:id/print` (200 HTML, title "Credit note"; 404 `not_found`; 502 `totals_differ`; 502 `invoice_service_unavailable`). The error table lists the new route for those three codes. Remove every `state` mention for returns.
3. Commit: `Docs: returns use condition, credit note route`.

Verify: `bash scripts/test.sh` passes (docs are not tested; the Grep check above is the verification).

## Task 5: final check

1. `bash scripts/test.sh` passes.
2. `npm run build` passes.
3. A Grep for `\bstate\b` in `src/returns`, `test/returns-*`, `docs/api.md` finds no return field (the order status is a different field and stays).

## Notes

- Rollback (from the spec): revert the app commit first, then the invoice service commit. The reverse migration is `ALTER TABLE returns RENAME COLUMN condition TO state;`. No data is lost in either direction.
- Release order: deploy the invoice service (task 2) before or with the app (tasks 3 and 4).
- No formatting step: zforge formats the change's files.
- The migration number is 013 (012 belongs to another change).
- The tests need the local database; the variables `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL` are read from the environment and are not written into any file.
- Task count: 5.
