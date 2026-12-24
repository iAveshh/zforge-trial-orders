# Plan: Returns report by product (issue-32, #32)

Tier: medium. Tasks: 5. Every task ends with a green `bash scripts/test.sh`, so the tree is never left red between commits.

Files touched: `src/reports/store.ts`, `src/reports/routes.ts`, `src/web/layout.ts`, and the new `test/returns-report.test.ts`. No migration, no API change, no new dependency. `src/returns/refund.ts` and `src/returns/store.ts` are read only (`lineRefundCents` is already exported; `priceReturns` stays private and is not touched).

Project commands used: only `bash scripts/test.sh` (the stack test command, which also runs the type check) and `npm run build` (the stack build command). The install command `bash scripts/install.sh` is not needed because dependencies are already installed.

Local-service variables: the tests read `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL` from the environment through the existing `test/helpers/app.ts`. Nothing in this plan starts a service or hard-codes a value.

## Decisions taken in the plan

- The product refund is priced per (return, order line) group with `lineRefundCents(group, before, requested)`. `before` is the pieces of that line returned by earlier returns only and does not advance inside one return. The sum over the groups of a return equals what `returnRefundCents` gives for that return (verified in Task 1 by a test).
- Products are sorted in code-point order (plain `<` comparison in JavaScript) for the tie-break, on purpose: the builder must not depend on the order of its input, and the spec only asks for "product code" order. The SQL `ORDER BY` is not relied on for the tie-break (the stock report relies on SQL; this report does not).
- The pure builder `buildReturnsRows` is separated from the query so the pricing and ordering rules can be tested without a database, as `buildStockRows` is.

## Task 1: pricing and grouping rules as a pure function

Acceptance criteria covered: 3, 4, 5, 6.

1. Write the failing test. In `test/returns-report.test.ts`, add a `describe('returns report rows')` block with these cases, calling `buildReturnsRows` from `src/reports/store.ts` (it does not exist yet, so the file fails to import):
   - Two unopened pieces of product A in return 1 and one damaged piece of product A in return 2 give unopened 2, damaged 1, total 3.
   - A product with no returned lines does not appear in the output.
   - Two products with equal totals are ordered by code (`A-...` before `B-...`); a product with a larger total comes first regardless of code.
   - A line named twice in one return (two entries with the same `orderLineId`) gives the same refund as one entry with the summed quantity, and that refund equals `returnRefundCents` on the same entries.
   - A line returned again in a later return is priced after the earlier pieces: with unit price 100, tax rate 0.2, two pieces in return 1 and one piece in return 2, the refund of return 2 equals `lineRefundCents({unitPriceCents:100,taxRate:0.2}, 2, 1)`.
   - The refund of a product whose lines are in two returns equals the sum of `returnRefundCents` over those returns when each return holds a single line of that product.
   Run `bash scripts/test.sh`. Expected result: fails, because `buildReturnsRows` is not exported and the import fails.
2. Implement. In `src/reports/store.ts` add:
   - `export interface ReturnsEntry { returnId: number; condition: 'unopened' | 'damaged'; orderLineId: number; productId: number; code: string; name: string; quantity: number; unitPriceCents: number; taxRate: number; }` (`ReturnState` is imported from `src/returns/input.ts`; use it rather than the string literal).
   - `export interface ReturnsRow { productId: number; code: string; name: string; unopened: number; damaged: number; refundCents: number; }`.
   - `export function buildReturnsRows(entries: ReturnsEntry[]): ReturnsRow[]`. The function does not assume the input is sorted. First group all entries by `returnId`, and take the returns in ascending id order. Process one return at a time: group its entries by `orderLineId` and sum the quantities, keeping that group's unit price and tax rate (entries of one line must agree on them; a mismatch throws, as `returnRefundCents` does). Price each group with `lineRefundCents(group, before, requested)`, where `before` is the pieces of that line returned by earlier returns. `before` is read from a map that is updated only after the whole return is processed, so it does not advance inside one return. Add the group refund to the product's total. Add the quantity to `unopened` or `damaged` by `condition`. Build one row per product that appears, then sort by `unopened + damaged` descending, then by `code` in code-point order.
3. Run `bash scripts/test.sh`. Expected result: passes, exit 0.
4. Commit: `Returns report: pricing and rows (issue-32)`.

## Task 2: the database query

Acceptance criteria covered: 2, 3, 4, 5, 6, 8.

1. Write the failing test. In the same test file, add `describe('returns report from the database')` using `startApp()` from `test/helpers/app.ts`. Set up through the existing HTTP API: two products, an order for each, shipped and invoiced as the existing returns tests do (copy the setup helpers from `test/returns-rows.test.ts` or `test/returns-web.test.ts`). Record one unopened and one damaged return. Call `returnsReport(app.db.pool)` (not yet exported). Expected: fails on the import. Run `bash scripts/test.sh`, expected: fails.
2. Implement `export async function returnsReport(pool: pg.Pool): Promise<ReturnsRow[]>` in `src/reports/store.ts`. Query:
   `SELECT r.id AS "returnId", r.condition, rl.order_line_id AS "orderLineId", rl.quantity, l.product_id AS "productId", p.code, p.name, l.unit_price_cents AS "unitPriceCents", l.tax_rate AS "taxRate" FROM return_lines rl JOIN returns r ON r.id = rl.return_id JOIN order_lines l ON l.id = rl.order_line_id JOIN products p ON p.id = l.product_id ORDER BY r.id, rl.id`
   Then return `buildReturnsRows(rows)`. The query only reads. Refunds are included whether or not `refunded_at` is set (acceptance 4).
3. Add two DB tests. (a) Acceptance 4: record one unopened return and one damaged return, refund the first through the existing refund call, then assert that the report's refund total for the product equals the `refundCents` that `GET /api/orders/:id/returns` returns for each return, summed, both before and after the refund. (b) Acceptance 8, a guard test: snapshot `products`, `product_stock`, and the columns `refunded_at`, `refund_cents` and `refund_reference` of `returns`, plus `return_lines`, load the report, and expect the snapshot unchanged. This test passes as soon as it is written, because the query only reads; that is the intended guard, so it is not a red-first test. Run `bash scripts/test.sh`. Expected: passes.
4. Commit: `Returns report: store query (issue-32)`.

## Task 3: the page and its route

Acceptance criteria covered: 1, 2, 6.

1. Write the failing test. In the test file, add `describe('returns report page')`:
   - `GET /reports/returns` answers 200, and the text contains `<h1>Returns report</h1>`.
   - The table headers are exactly `Code`, `Name`, `Unopened`, `Damaged`, `Refunds` (as `headerCells` in `test/stock-report.test.ts` reads them; copy that helper).
   - One body row per product with returns, cells `[code, name, unopened, damaged, formatCents(refund)]`, in the order of Task 1.
   - With no returns at all, the page is 200 with the headers and no `<tr>` in the tbody.
   Expected: fails with 404.
2. Implement in `src/reports/routes.ts`: a `returnsReportPage(rows: ReturnsRow[]): Html` function in the same style as `stockReportPage` (`<div class="table">`, `<table>`, `class="number"` on numeric columns), using `layout('Returns report', ...)`. Format the refund with `formatCents` from `src/shared/text.js`, which the order page uses. Add to the `reportRoutes` array: `{ method: 'GET', path: '/reports/returns', handle: async ({ pool }) => ({ page: returnsReportPage(await returnsReport(pool)) }) }`. Escaping: all text goes through the `html` template, so names are escaped.
3. Run `bash scripts/test.sh`. Expected: passes.
4. Commit: `Returns report: page and route (issue-32)`.

## Task 4: the navigation link

Acceptance criteria covered: 7.

1. Write the failing test. In the test file, add a test that `GET /`, `GET /products` and `GET /no-such-page` each contain `<a href="/reports/stock">Stock report</a>\s*<a href="/reports/returns">Returns report</a>`. Expected: fails.
2. In `src/web/layout.ts`, add `<a href="/reports/returns">Returns report</a>` directly after the `Stock report` line in the nav. Do not change the other links.
3. Run `bash scripts/test.sh`. Expected: passes, including the existing link test in `test/stock-report.test.ts`, whose regex still matches.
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
