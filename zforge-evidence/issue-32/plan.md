# Plan: Returns report by product (issue-32, #32)

Tier: medium. Tasks: 5. Every task ends with a green `bash scripts/test.sh`, so the tree is never left red between commits.

Files touched: `src/reports/store.ts`, `src/reports/routes.ts`, `src/web/layout.ts`, and the new `test/returns-report.test.ts`. No migration, no API change, no new dependency. `src/returns/refund.ts` and `src/returns/store.ts` are read only (`lineRefundCents` is already exported; `priceReturns` stays private and is not touched).

Project commands used: only `bash scripts/test.sh` (the stack test command, which also runs the type check) and `npm run build` (the stack build command). The install command `bash scripts/install.sh` is not needed because dependencies are already installed.

Local-service variables: the tests read `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL` from the environment through the existing `test/helpers/app.ts`. Nothing in this plan starts a service or hard-codes a value.

Money and tax: prices are whole cents and tax rates are whole basis points (`2000` = 20%, see `src/pricing/price.ts`). Every test uses a rate such as `2000`, never a fraction such as `0.2`, because `lineTaxCents` calls `BigInt(line.taxRate)`.

## Decisions taken in the plan

- The product refund is priced per (return, order line) group with `lineRefundCents(group, before, requested)`. `before` is the pieces of that line returned by earlier returns only and does not advance inside one return. The sum over the groups of a return equals what `returnRefundCents` gives for a return that holds one line of the product (verified in Task 1 by a test); the per-return totals across several products are checked by the DB test in Task 2.
- Products are sorted in code-point order (plain `<` comparison in JavaScript) for the tie-break, on purpose: the builder must not depend on the order of its input, and the spec only asks for "product code" order. The SQL `ORDER BY` is not relied on for the tie-break (the stock report relies on SQL; this report does not).
- The pure builder `buildReturnsRows` is separated from the query so the pricing and ordering rules can be tested without a database, as `buildStockRows` is.
- Test data: the page tests (Task 3) and the database tests (Task 2) each create their own data. The report covers every order, so no test relies on the absence of data left by another test; database assertions look up a product's row by its id.

## Task 1: pricing and grouping rules as a pure function

Acceptance criteria covered: 3, 4, 5, 6.

1. Write the failing test. In `test/returns-report.test.ts`, add a `describe('returns report rows')` block with these cases, calling `buildReturnsRows` from `src/reports/store.ts` (it does not exist yet, so the file fails to import). Prices in the rounding cases are 333 cents at a tax rate of 2000 basis points:
   - Two unopened pieces of product A in return 1 and one damaged piece of product A in return 2 give unopened 2, damaged 1, total 3.
   - A product with no returned lines does not appear in the output.
   - Two products with equal totals are ordered by code (`A-...` before `B-...`); a product with a larger total comes first regardless of code.
   - Rounding and `before`: one piece of the line (`unitPriceCents` 333, `taxRate` 2000) in return 1 and one piece of the same line in return 2. The refund of return 1 is 400 and the refund of return 2 is 399, so the product total is 799, not 800. Return 2's refund equals `lineRefundCents({unitPriceCents:333,taxRate:2000}, 1, 1)`, which is 399.
   - A line named twice in one return, one piece each (two entries with the same `orderLineId`, price 333, rate 2000): the refund is 799, not 800, and equals `returnRefundCents` on the same entries and equals one entry with quantity 2.
   - The refund of a product whose lines are in two returns equals the sum of `returnRefundCents` over those returns when each return holds a single line of that product.
   Run `bash scripts/test.sh`. Expected result: fails, because `buildReturnsRows` is not exported and the import fails.
2. Implement. In `src/reports/store.ts` add:
   - `export interface ReturnsEntry { returnId: number; condition: ReturnState; orderLineId: number; productId: number; code: string; name: string; quantity: number; unitPriceCents: number; taxRate: number; }` (`ReturnState` is imported from `src/returns/input.ts`; use it rather than the string literal, and `condition` is `'unopened' | 'damaged'`).
   - `export interface ReturnsRow { productId: number; code: string; name: string; unopened: number; damaged: number; refundCents: number; }`.
   - `export function buildReturnsRows(entries: ReturnsEntry[]): ReturnsRow[]`. The function does not assume the input is sorted. First group all entries by `returnId`, and take the returns in ascending id order. Process one return at a time: group its entries by `orderLineId` and sum the quantities, keeping that group's unit price and tax rate (entries of one line must agree on them; a mismatch throws, as `returnRefundCents` does). Price each group with `lineRefundCents(group, before, requested)`, where `before` is the pieces of that line returned by earlier returns. `before` is read from a map that is updated only after the whole return is processed, so it does not advance inside one return. Add the group refund to the product's total. Add the quantity to `unopened` or `damaged` by `condition`. Build one row per product that appears, then sort by `unopened + damaged` descending, then by `code` in code-point order.
3. Run `bash scripts/test.sh`. Expected result: passes, exit 0.
4. Commit: `Returns report: pricing and rows (issue-32)`.

## Task 2: the database query

Acceptance criteria covered: 2, 3, 4, 5, 6, 8.

1. Write the failing test. In the same test file, add `describe('returns report from the database')`. Start the app with an invoice service, as `test/returns-refund.test.ts` does: `service = await startInvoiceService()` and `app = await startApp({ invoiceServiceUrl: service.url })` in `beforeAll`; `await app.stop()` and `await service.stop()` in `afterAll`. Copy the `shipped`, `payInvoice` and `recordReturn` helpers from `test/returns-refund.test.ts`. `payInvoice` needs the invoice service; `startApp()` alone answers 502 to the invoice call. Call `returnsReport(app.db.pool)` (not yet exported). Expected: fails on the import. Run `bash scripts/test.sh`, expected: fails.
2. Implement `export async function returnsReport(pool: pg.Pool): Promise<ReturnsRow[]>` in `src/reports/store.ts`. Query:
   `SELECT r.id AS "returnId", r.condition, rl.order_line_id AS "orderLineId", rl.quantity, l.product_id AS "productId", p.code, p.name, l.unit_price_cents AS "unitPriceCents", l.tax_rate AS "taxRate" FROM return_lines rl JOIN returns r ON r.id = rl.return_id JOIN order_lines l ON l.id = rl.order_line_id JOIN products p ON p.id = l.product_id ORDER BY r.id, rl.id`
   Then return `buildReturnsRows(rows)`. The query only reads. Refunds are included whether or not `refunded_at` is set (acceptance 4).
3. Add two DB tests, each on its own products so that the other tests' data does not matter:
   (a) Acceptance 4: product P with price 333 and tax rate 2000, stock 10. Order 3 pieces of P, place, ship. Record an unopened return of 1 piece (first return), then a damaged return of 2 pieces (second return). Pay the invoice (`payInvoice`). Read the GET answers `GET /api/orders/:id/returns`: refunds are 400 and 799. Assert that the report row for P (found by `productId`, not by comparing the whole list) has `refundCents` 1199, both before the refund and after `POST /api/returns/:id/refund` on the first return. The GET sum and the report must agree at both points. The `unopened` and `damaged` counts of the row are 1 and 2.
   (b) Acceptance 8, a guard test: snapshot `products`, `product_stock`, the columns `refunded_at`, `refund_cents` and `refund_reference` of `returns`, and `return_lines`, load the report, and expect the snapshot unchanged. This test passes as soon as it is written, because the query only reads; that is the intended guard, so it is not a red-first test.
   Run `bash scripts/test.sh`. Expected: passes.
4. Commit: `Returns report: store query (issue-32)`.

## Task 3: the page and its route

Acceptance criteria covered: 1, 2, 6.

1. Write the failing test. In the test file, add `describe('returns report page')`. Use its own `startApp()` with fixed data created in `beforeAll` (as `test/stock-report.test.ts` does), with no invoice service needed, since the report does not depend on payment:
   - Products: `RR-A` 'Apple' (price 333, tax rate 2000, stock 10); `RR-B` 'Bolt' (price 100, tax rate 0, stock 10); `RR-C` 'Cable' (price 100, tax rate 0, stock 10), which has no returns.
   - Order 1 with 3 pieces of `RR-A` and 2 pieces of `RR-B`, placed and shipped with the `SHIPMENT` helper from `test/helpers/orders.ts`, as `test/returns-refund.test.ts` does. Returns on order 1: `RR-A` unopened 2 pieces; then `RR-A` damaged 1 piece (the second return on the same line, priced after the earlier 2 pieces); `RR-B` damaged 1 piece.
   - Expected refunds: `RR-A` in all is 1199 cents (the 2 unopened pieces give 799, the third piece after them gives 400); `RR-B` is 100 cents. Compare cells to `formatCents(1199)` and `formatCents(100)`, imported from `src/shared/text.js`, not to hand-written strings.
   - `GET /reports/returns` answers 200, and the text contains `<h1>Returns report</h1>`.
   - The table headers are exactly `Code`, `Name`, `Unopened`, `Damaged`, `Refunds` (as `headerCells` in `test/stock-report.test.ts` reads them; copy that helper and `bodyRows`).
   - Body rows, in order: `['RR-A', 'Apple', '2', '1', formatCents(1199)]`, then `['RR-B', 'Bolt', '0', '1', formatCents(100)]`. `RR-C` does not appear.
   - Empty case: a separate `startApp()` with no returns at all. The page is 200 with the headers and no `<tr>` in the tbody.
   Expected: fails with 404.
2. Implement in `src/reports/routes.ts`: a `returnsReportPage(rows: ReturnsRow[]): Html` function in the same style as `stockReportPage` (`<div class="table">`, `<table>`, `class="number"` on numeric columns), using `layout('Returns report', ...)`. Format the refund with `formatCents` from `src/shared/text.js`, which the order page uses. Add to the `reportRoutes` array: `{ method: 'GET', path: '/reports/returns', handle: async ({ pool }) => ({ page: returnsReportPage(await returnsReport(pool)) }) }`. Escaping: all text goes through the `html` template, so names are escaped.
3. Run `bash scripts/test.sh`. Expected: passes.
4. Commit: `Returns report: page and route (issue-32)`.

## Task 4: the navigation link

Acceptance criteria covered: 7.

1. Write the failing test. In the test file, add a test that `GET /`, `GET /products` and `GET /no-such-page` each contain `<a href="/reports/stock">Stock report</a>\s*<a href="/reports/returns">Returns report</a>`. Expected: fails.
2. In `src/web/layout.ts`, add `<a href="/reports/returns">Returns report</a>` directly after the `Stock report` line in the nav. Do not change the other links.
3. Run `bash scripts/test.sh`. Expected: passes, including the existing link tests in `test/stock-report.test.ts` and `test/warehouses-page.test.ts`, whose regexes still match and which are left unchanged.
4. Commit: `Returns report: navigation link (issue-32)`.

## Task 5: build and full check

Acceptance criteria covered: all eight, as a final check.

1. Run `npm run build`. Expected result: passes (exit 0, no TypeScript errors in the emitted build).
2. Run `bash scripts/test.sh` on the whole change. Expected result: passes, exit 0, with the type check, the TypeScript tests and the invoice-service tests all green.
3. No commit in this task unless a fix was needed; a fix gets its own commit with a failing test first.

## Out of scope and risks

- No charts, downloads, CSV or JSON output, no date range, no filter, no drill-down, no schema change. Matches the spec's non-goals.
- Paid-only refund totals (open question in spec.md) are not in this plan; the plan counts every priced refund, as the spec's current draft says. A follow-up would change `returnsReport` and `buildReturnsRows` only.
- Performance: the report reads every return line on each load, which the spec accepts for the current size.
- Rollback: revert the commits. No data changes.
