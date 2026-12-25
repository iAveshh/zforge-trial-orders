# Plan: heavy orders pay 15.00 shipping (issue-100)

Spec: `zforge-evidence/issue-100/spec.md` (approved). Tier: medium. Tasks: 5. Full test runs: 8, plus one build run.

Commands a task may run (from `zforge.yaml`): test `bash scripts/test.sh`, build `npm run build`. Dependencies are assumed installed by the workflow's install step; no other project command is used. Every test run in this plan is the full `bash scripts/test.sh`.

Each task leaves the tree green at its commit: its tests are written and seen to fail first, then the implementation makes them pass.

## Task 1: the shipping rule, and the weights of the lines

Files: `src/pricing/price.ts`, `src/orders/store.ts`, `test/price.test.ts`, `test/orders.test.ts`, `test/orders-csv.test.ts`.

1. Test first:
   - `test/price.test.ts`: the shared cases get `weightGrams: 0` on their lines (the JSON file `test-data/pricing-cases.json` is not changed). New cases: goods of 30,000 g (one line, quantity 1, weight 30000) give `shippingCents(...)` = 750 (AC1 boundary); goods of 30,001 g give 1500; two lines (quantity 2 of 15,000 g and quantity 1 of 1 g, sum 30,001 g) give 1500; `orderTotals` of the 30,001 g order has `netCents` = goods + 1500 and the tax of the goods only.
   - `test/orders.test.ts`: the test that compares `listLinesOf` output with `toEqual` expects a `weightGrams` on each line (the product's `weight_grams`).
   - `test/orders-csv.test.ts`: the oracle `orderTotals(...)` gets `weightGrams` on its lines.
   Run: `bash scripts/test.sh`. Expected: fails (`shippingCents` is not exported; the loaders do not return `weightGrams`).
2. Implement `src/pricing/price.ts`: keep `SHIPPING_CENTS = 750` exported. Add `HEAVY_WEIGHT_GRAMS = 30000`, `HEAVY_SHIPPING_CENTS = 1500`, `export interface WeighedLine extends PricedLine { weightGrams: number }`, and `export function shippingCents(lines: WeighedLine[]): number`, returning 1500 when the sum of `quantity * weightGrams` is strictly greater than 30000, else 750. `orderTotals(lines: WeighedLine[])` starts from `shippingCents(lines)` instead of the constant. `lineNetCents` and `lineTaxCents` keep taking `PricedLine`.
   Implement `src/orders/store.ts`:
   - `OrderLine` gets `weightGrams: number`; `listLines` selects `p.weight_grams AS "weightGrams"` (it already joins `products`).
   - `listLinesOf` returns `WeighedLine` values: add `JOIN products p ON p.id = l.product_id` and select `p.weight_grams AS "weightGrams"`.
   - `listOrderExport` joins `products` for `weight_grams` in its lines query; its line type changes from `PricedLine & { orderId }` to `WeighedLine & { orderId }`. Its total stays `orderTotals(lines).totalCents` in this task; the invoice total for an invoiced order is added in Task 3.
   Every other caller of `orderTotals` in `src/` and `test/` (found by searching for `orderTotals(`) passes `weightGrams` on its lines, so the type check passes.
3. Run `bash scripts/test.sh`. Expected: passes, including the new price cases and the `weightGrams` tests.

Commit: `Heavy orders pay 15.00 shipping: the rule and the weights`.

## Task 2: invoice shipping derived from the stored net, and the invoice totals loader

Files: `src/invoices/store.ts`, `src/orders/store.ts`, `test/heavy-shipping.test.ts` (new), `test/invoices.test.ts`.

1. Test first in `test/heavy-shipping.test.ts`:
   - `invoiceShippingCents(invoice, lines)` returns the invoice's `netCents` minus the sum of `lineNetCents` of the lines: a light invoice of goods 1000 with stored net 1750 gives 750; a heavy invoice of goods 1000 with stored net 2500 gives 1500.
   - `listInvoiceTotalsOf(pool, orderIds)` returns a `Map<orderId, Invoice>` from one query; an order with no invoice has no entry; an empty id list gives an empty map.
   Run: `bash scripts/test.sh`. Expected: fails (the functions are not exported).
2. Implement:
   - `src/invoices/store.ts`: `export function invoiceShippingCents(invoice: Totals, lines: PricedLine[]): number` = `invoice.netCents - lines.reduce((s, l) => s + lineNetCents(l), 0)`.
   - `src/orders/store.ts`: `export async function listInvoiceTotalsOf(db, orderIds: number[]): Promise<Map<number, InvoiceTotals>>` with one query `SELECT id, number, order_id AS "orderId", status, issued_at AS "issuedAt", net_cents AS "netCents", tax_cents AS "taxCents", total_cents AS "totalCents" FROM invoices WHERE order_id = ANY($1::int[])` (the column list is written out here, because `COLUMNS` in `src/invoices/store.ts` is not exported). `InvoiceTotals` is declared in this file with the fields listed; it does not import from `src/invoices/store.ts`, because that file imports `getOrder` from this one and the reverse import would make a cycle. It returns an empty map for an empty id list. Check the column names against the `invoices` migration before writing the query.
   - `src/invoices/store.ts`: `createInvoice` takes its totals from `orderTotals(order.lines)`, which now uses `shippingCents`. `serviceRequest(pool, order, invoice | undefined, shippingCents: number)` takes the shipping as a parameter: `createInvoice` passes `shippingCents(order.lines)`, and `printableInvoice` passes `invoiceShippingCents(invoice, order.lines)` (it already loads the order). The `SHIPPING_CENTS` import is removed here.
3. Run `bash scripts/test.sh`. Expected: passes; existing invoice tests keep their totals (light orders are unchanged).

Commit: `Heavy orders: invoice shipping derived from the stored net, invoice totals loader`.

## Task 3: the routes, the Shipping rows, and the invoiced heavy orders

Files: `src/orders/routes.ts`, `src/orders/store.ts`, `src/orders/pages.ts`, `src/invoices/routes.ts`, `src/invoices/pages.ts`, `test/orders.test.ts`, `test/orders-csv.test.ts`, `test/heavy-shipping.test.ts`.

This task joins the former Tasks 4 and 5: the pages take the shipping amount and show the row in the same commit as the routes that pass it, so the type check and the tests pass together.

1. Test first:
   - `test/orders.test.ts`: the test "shows the net with shipping, the tax and the total on every status" expects four rows for a light order: Net with shipping, Shipping (7.50), Tax, Total. Its row regex (around line 362) is updated so these four rows are adjacent. The test "rounds the tax half up, to the cent" (around line 369) also expects the Shipping row (7.50) between its Net with shipping and Tax rows.
   - `test/orders-csv.test.ts`: a new case, a heavy order invoiced before the change (its invoice row inserted directly with `net_cents` = goods + 750, tax = the goods' tax only, total = net + tax). The CSV `total` is the invoice's `total_cents`, not the live total (AC3). The invoice service is `startRecordingService` (`test/helpers/invoice-service.ts`), which returns the totals computed from the `shipping_cents` it receives.
   - `test/heavy-shipping.test.ts`, the uninvoiced heavy order (30,001 g of goods): `GET /orders/:id` shows `<dt>Shipping</dt>\s*<dd>15.00</dd>` and the total with it; `GET /orders` shows the total with it; `GET /api/orders.csv` shows it (AC2). After its invoice is made, `GET /invoices/:id` shows `<dt>Shipping</dt>\s*<dd>15.00</dd>`, and `GET /invoices/:id/print` contains `<tr><th>Shipping</th><td class="number">15.00</td></tr>` (the service's row; the recording stub returns it as the service does), with the request carrying `shipping_cents` 1500 (AC2).
   - `test/heavy-shipping.test.ts`, the heavy order invoiced before the change (the setup as in the CSV case above): `GET /orders/:id`, `GET /orders`, `GET /api/orders.csv` and `GET /invoices/:id/print` all show the invoice's own totals (net with 750 shipping, tax of the goods, total). The printed invoice sends `shipping_cents` 750 to the recording service, and `checkSameTotals` passes, so there is no `totals_differ` (AC3). The test uses `startRecordingService` and reads its recorded requests.
   Run: `bash scripts/test.sh`. Expected: fails.
2. Implement:
   - `src/orders/routes.ts` `/orders` list: `listInvoiceTotalsOf` for the listed ids; each row's totals are the invoice's `netCents`, `taxCents`, `totalCents` when invoiced, else `orderTotals(lines)`. The sort uses the same row totals.
   - `src/orders/routes.ts` `/orders/:id`: `getOrder` returns only `invoiceId` and `invoiceNumber`, so the route also calls `listInvoiceTotalsOf(pool, [id])` for the invoice's totals. `totals` = those invoice totals when invoiced, else `orderTotals(order.lines)`; the shipping amount = `invoiceShippingCents(invoice, order.lines)` when invoiced, else `shippingCents(order.lines)`; both go to `orderPage`.
   - `src/orders/store.ts` `listOrderExport`: `listInvoiceTotalsOf` for the exported ids; an invoiced order's `totalCents` is the invoice's `total_cents`; a live order keeps `orderTotals(lines).totalCents`. The CSV route uses that export.
   - `src/orders/pages.ts`: `orderPage` takes the shipping amount and renders a Shipping row between "Net, with shipping" and Tax. `ordersPage` shows only the total, no Shipping row.
   - `src/invoices/routes.ts` (the invoice page route already loads the order): pass `invoiceShippingCents(invoice, order.lines)` to the invoice page.
   - `src/invoices/pages.ts`: the same Shipping row between "Net, with shipping" and Tax.
3. Run `bash scripts/test.sh`. Expected: passes, including `test/invoice-service-down.test.ts` (its Net row is unchanged).

Commit: `Heavy orders: order pages, list, CSV and invoice show the rule or the invoice totals`.

## Task 4: returns keep refunding lines only, and the documentation

Files: `test/returns-rules.test.ts` (no code change), `README.md` (line 55), `docs/api.md`.

1. Exception to test-first: the return code (`src/returns/refund.ts`) already ignores shipping and is not changed, so this is a regression pin that passes before and after. Add one assertion: a return of a heavy order's lines refunds only the lines' price and tax, using `lineNetCents` and `lineTaxCents` without a weight (AC5).
2. Documentation, prose only, not read by a test:
   - `README.md` line 55: change "Shipping is 7.50 for each order, without tax." to say 7.50 for an order whose goods weigh 30 kg or less, and 15.00 for more than 30 kg (30,000 g), without tax.
   - `docs/api.md`: update any shipping amount the same way; the CSV paragraph (line 166) says the total includes shipping, which stays true. Add `weightGrams` to the sentence that describes the `lines` in the API answers (the lines now carry the product's weight).
3. Run `bash scripts/test.sh`. Expected: passes.

Commit: `Returns of heavy orders refund the lines only; document the 30 kg rule`.

## Task 5: the whole check

1. Run `bash scripts/test.sh`. Expected: all tests pass (type check, API and page tests, invoice service tests).
2. Run `npm run build`. Expected: passes.

No commit (nothing changed).

## Coverage of the acceptance criteria

- AC1 (rule, boundary 30,000 and 30,001 g): Task 1.
- AC2 (heavy, not invoiced: page, list, CSV, invoice with a Shipping row; the list shows only the total): Tasks 3 and 2.
- AC3 (heavy invoiced before the change keeps its totals everywhere; the printed invoice sends 750): Tasks 2 and 3.
- AC4 (old invoices keep their stored totals; their shipping is derived from the stored net): Tasks 2 and 3.
- AC5 (returns refund lines only): Task 4.
