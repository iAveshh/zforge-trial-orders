# Plan: credit note (issue-30, #30)

Spec: `zforge-evidence/issue-30/spec.md` (approved). Tier: medium. Branch: `zforge/issue-30`. Revision 2: the requester's points of 2026-12-24 (feedback) are applied, the five tasks and their order are kept.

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

How the print route answers errors: `/returns/:id/print` is a web route. An error there is an HTML error page (`errorPage` in `src/app.ts`) with the status and the message only; the page does not show the error code. The tests check the status and the message through the app, and the error code (`not_found`, `totals_differ`, `invoice_service_unavailable`) by calling `creditNote` and `getReturn` directly. The spec's error codes are therefore the codes of the thrown errors; on the wire they are the HTTP statuses 404 and 502 with the page.

## Task 1: rename `state` to `condition` (AC10, AC11, AC12)

Files: `db/migrations/013_return_condition.sql` (new), `src/returns/input.ts`, `src/returns/store.ts`, `src/returns/routes.ts`, `test/returns-input.test.ts`, `test/returns-api.test.ts`, `test/returns-migration.test.ts`, `test/returns-condition-migration.test.ts` (new), `test/returns-refund.test.ts`, `test/returns-rules.test.ts`.

1. Failing tests first:
   - `test/returns-input.test.ts`: a body with `state: "damaged"` and no `condition` gives 400 `invalid_input`. A `condition` of `"lost"` gives 400 with the text "Condition must be unopened or damaged".
   - `test/returns-api.test.ts`: `POST /api/orders/:id/returns` with `condition` answers 201 with `condition` and no `state`. `GET /api/orders/:id/returns` and `POST /api/returns/:id/refund` answer with `condition` and no `state`.
   - `test/returns-migration.test.ts`: after all migrations the column `returns.condition` exists and `returns.state` does not.
   - `test/returns-condition-migration.test.ts` (new, the pattern of `test/product-stock-migration.test.ts`): copy every migration below 013 into a test folder under `zforge-work/` and run `migrate`; add an order with a shipment and two returns, one with `state` `unopened` and one with `damaged` (through the SQL of the existing returns tests or their helpers). Then copy `013_return_condition.sql` into the folder and run `migrate` again. Check that `returns.condition` holds `unopened` and `damaged` for those two rows, that `returns.state` no longer exists, and that `schema_migrations` has the row `013_return_condition.sql`.
   - Update the `state` references in `test/returns-refund.test.ts` and `test/returns-rules.test.ts` to `condition`.
   - Expected before the change: `bash scripts/test.sh` fails on these tests.
2. Implementation:
   - `db/migrations/013_return_condition.sql`: `ALTER TABLE returns RENAME COLUMN state TO condition;`. No data is copied; the CHECK constraint follows the column.
   - `src/returns/input.ts`: `ReturnInput` has `condition: ReturnState`. `readReturn` reads `condition` only and throws `invalid('Condition must be unopened or damaged')`. `ReturnState` keeps its two values.
   - `src/returns/store.ts`: `ReturnAnswer.condition` replaces `state`. The SQL in `recordReturn` (INSERT column), `refundReturn` and `listReturns` (`r.condition`, `AS "condition"`) uses `condition`.
   - `src/returns/routes.ts`: `record` destructures and passes `condition`.
   - `db/migrations/005_returns.sql` is not edited; the rename is in 013.
3. Commit: `Rename return state to condition (migration 013)`.

Verify: `bash scripts/test.sh` passes.

## Task 2: invoice service accepts `title`, `show_shipping` and `before` (AC4, AC15)

Files: `invoice-service/totals.py`, `invoice-service/render.py`, `invoice-service/server.py`, `invoice-service/test_totals.py`, `invoice-service/test_server.py`.

1. Failing tests first:
   - `test_totals.py`: the spec's example, unit price 643, tax rate 2000. A first return of 1 piece (`before` 0) gives tax 129 and total 772 (643 + 129). A second return of 1 piece (`before` 1) gives tax 257 - 129 = 128 and total 771 (643 + 128). Assert those two totals.
   - `test_totals.py`: `before` absent or 0 gives the same totals as now.
   - `test_server.py`: `before` that is not a whole number of 0 or more (a string, a negative number, a bool, a float) gives 400 `invalid_input`. `title` that is not text gives 400. `show_shipping` that is not true or false gives 400.
   - `test_server.py`: with `show_shipping` false the HTML has no "Shipping" row; with `title` "Credit note" the `<title>` and `<h1>` are "Credit note". Without these fields the page is unchanged (the Shipping row and the title "Invoice <number>").
   - Expected before the change: pytest fails on these tests.
2. Implementation:
   - `invoice-service/server.py` `read_invoice`: read `title` with `text(..., "title")` (default ""), `show_shipping` with `flag(..., "show_shipping")` (default True). Add `before` to each line dict that `read_invoice` builds, read with `whole(...)` and checked to be 0 or more (default 0). Put `title` and `show_shipping` in the invoice dict. An empty `title` keeps the invoice title "Invoice <number>".
   - `invoice-service/totals.py` `line_tax_cents(line)`: the tax is `round_half_up((before + quantity) * unit_price * rate / 10000) - round_half_up(before * unit_price * rate / 10000)`. `compute_totals` keeps the net (quantity times unit price) and the existing shape.
   - `invoice-service/render.py` `render_invoice`: the title is `invoice["title"]` if set, else "Invoice <number>". The Shipping row is printed only when `invoice["show_shipping"]` is true. The line tax in the table uses the same `before`-aware tax, so the rows and the totals agree.
3. Commit: `Invoice service: title, show_shipping and before on lines`.

Verify: `bash scripts/test.sh` passes.

## Task 3: the print route and the totals check (AC1 to AC3, AC5 to AC9, AC13, AC14)

Files: `src/invoices/service.ts`, `src/returns/store.ts`, `src/returns/print.ts` (new), `src/returns/routes.ts`, `test/helpers/invoice-service.ts` (one new helper), `test/returns-print.test.ts` (new).

The tests use the REAL invoice service (`invoice-service/server.py`) through `startRecordingService` from `test/helpers/invoice-service.ts`, which forwards to the real service and keeps the parsed body of every request. The page, the totals, the rows and the missing Shipping row are checked on the real service's page. `startFixedService` is used only for wrong totals and bad answers. For the slow case, a new helper `startSilentService()` in `test/helpers/invoice-service.ts` listens and never answers; the app gives up after its 5-second timeout, so that test sets a longer test timeout.

1. Failing tests first in `test/returns-print.test.ts`:
   - `GET /returns/:id/print` on the real service answers 200 with an HTML page; the `<title>` and `<h1>` are "Credit note"; the customer name and address are on the page; each returned line shows its code and name (description), quantity, unit price, tax rate, tax and net; the total equals the return's `refundCents`; there is no Shipping row.
   - The request recorded by `startRecordingService` has `title` "Credit note", `show_shipping` false, `shipping_cents` 0, no `number` (`req.number` is undefined), and `before` on each line.
   - AC5 on the real service: two returns of a line of 2 pieces at 643 cents, 20% tax, one piece each. The first page shows a total of 772 (7.72) and its `refundCents` is 772; the second shows 771 (7.71) and its `refundCents` is 771.
   - AC6 on the real service: a return that names one order line twice prints one row for that line, with the pieces added; the total equals `refundCents`.
   - AC7 with `startFixedService(200, <answer with other net, tax or total>)`: the answer is status 502 with an HTML error page whose message is "The invoice service computed other totals, so nothing was saved"; no credit note page. A really different total is tested the same way. Calling `creditNote` directly throws an error with code `totals_differ`.
   - AC8 with `startFixedService(500, '{}')`, `startFixedService(200, '{"status":"no"}')` (a bad answer), a closed port (the service is down), and `startSilentService()` (slow, timeout): each answers status 502 with the error page and the message "The invoice service did not answer"; calling `creditNote` directly throws code `invoice_service_unavailable` in each case.
   - AC9: `GET /returns/<unknown id>/print` and `GET /returns/abc/print` answer 404 with the error page; `getReturn` throws code `not_found` in both cases.
   - AC13: a print changes no stock, no refund and no order status (compare the rows of `product_stock`, `returns`, `orders` before and after).
   - AC14: a return that is not refunded (no refund yet, invoice not paid) prints.
   - Expected before the change: the tests fail (404 or 500 for the route).
2. Implementation:
   - `src/invoices/service.ts`: `InvoiceRequest` gets optional `title?: string`, `show_shipping?: boolean`, and `before?: number` on each line. The JSON shape of the answer is unchanged.
   - `src/returns/store.ts`: add `getReturn(pool, id)` that loads the return (id, order id, condition, and its lines with the pieces, the order line's unit price, tax rate, code and name) and throws `notFound('Return')` when it is missing. A malformed id is rejected as the other `:id` routes do.
   - `src/returns/print.ts` (new): `creditNote(pool, invoiceServiceUrl, returnId)`.
     - The order (`getOrder`) and the customer (`findCustomer`) are loaded as `serviceRequest` in `src/invoices/store.ts` does.
     - One request line per order line of the return. A line named twice is merged into one line with the pieces added. `before` is the pieces of the same order line returned by earlier returns of the order (returns with a smaller id), counted as `listReturns` counts them.
     - Each request line: `description` (`${code} ${name}`, as the invoice's line), `quantity` (pieces this return brings back), `unit_price_cents`, `tax_rate`, `agreed_price` and `normal_price_cents` from the order line (as the invoice's line), and `before`.
     - Own totals: net is pieces times unit price. Tax per line is `lineTaxCents({ quantity: before + quantity, unitPriceCents, taxRate }) - lineTaxCents({ quantity: before, unitPriceCents, taxRate })`, where `lineTaxCents` is imported from `src/pricing/price.ts`. Net plus tax must equal `returnRefundCents` of the same lines (from `src/returns/refund.ts`, which is not changed).
     - Call `askInvoiceService(url, { title: 'Credit note', show_shipping: false, shipping_cents: 0, customer, lines })` with no `number`.
     - Compare the service's `netCents`, `taxCents` and `totalCents` with the own values. Any difference throws `new AppError(502, 'totals_differ', ...)` (from `src/http/errors.js`) and no page is returned.
     - Return the service's `html`.
   - `src/returns/routes.ts`: new `GET /returns/:id/print` handler, the pattern of `/invoices/:id/print` in `src/invoices/routes.ts`: `{ page: new Html(await creditNote(...)) }`. Errors reach the page through the app's error handling (`errorPage`).
   - The app writes nothing: no stock, refund or order status change.
3. Commit: `Credit note: GET /returns/:id/print through the invoice service`.

Verify: `bash scripts/test.sh` passes; `npm run build` passes.

## Task 4: docs (AC16)

Files: `docs/api.md`.

1. Check first: `Grep` for `state` in the Returns section of `docs/api.md` (the section starting at "## Returns") finds the old field in the request body, its description and the answer example. This is the failing check.
2. Change: the Returns section uses `condition` everywhere a return has `state`. Describe `GET /returns/:id/print`: it answers 200 with an HTML page titled "Credit note". It answers errors with an HTML error page that shows the status and the message only, not an error code: 404 for an unknown or malformed return id; 502 when the invoice service's totals differ ("The invoice service computed other totals, so nothing was saved"); 502 when the invoice service does not answer ("The invoice service did not answer"). Add these to the error table with the route `GET /returns/:id/print` and say that this route answers with a page. Remove every return `state` mention.
3. Commit: `Docs: returns use condition, credit note route`.

Verify: `bash scripts/test.sh` passes (docs are not tested; the Grep check above is the verification).

## Task 5: final check

1. `bash scripts/test.sh` passes.
2. `npm run build` passes.
3. A Grep for `\bstate\b` in `src/returns`, in `docs/api.md` (the Returns section) and in `test/returns-*.test.ts` finds no return field. The exceptions are the lines that send the old body on purpose to check that it is refused (in `test/returns-input.test.ts` and `test/returns-api.test.ts`) and the order status, which is a different field and stays.

## Notes

- Rollback (replaces the rollback of the spec, which is corrected here): the app refuses to start while migration 013 is recorded and its file is missing (`src/db/migrate.ts`). So the rollback runs first, in one transaction, before the older app starts:
  `BEGIN; ALTER TABLE returns RENAME COLUMN condition TO state; DELETE FROM schema_migrations WHERE name = '013_return_condition.sql'; COMMIT;`
  Stop the new app before running it. Then revert the app commit, then the invoice service commit. No data is lost in either direction. The pull request text carries the same rollback when verify writes it.
- Release order: deploy the invoice service (task 2) before or with the app (tasks 3 and 4).
- No formatting step: zforge formats the change's files.
- The migration number is 013 (012 belongs to another change).
- The tests need the local database; the variables `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL` are read from the environment and are not written into any file.
- Task count: 5.
