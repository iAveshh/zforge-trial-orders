# Plan: heavy orders pay 15.00 shipping (issue-100)

Spec: `zforge-evidence/issue-100/spec.md` (approved). Tier: medium. Tasks: 8.

Commands a task may run (from `zforge.yaml`): test `bash scripts/test.sh`, build `npm run build`. Dependencies are assumed installed by the workflow's install step; no other project command is used.

Each task leaves the tree green: its test is written and seen to fail first, then the implementation makes it pass.

## Task 1: the shipping rule in the price module

Files: `src/pricing/price.ts`, `test/price.test.ts`.

1. Test first. In `test/price.test.ts` add cases:
   - goods of 30,000 g (one line, quantity 1, weight 30000) give `shippingCents([...])` = 750 (AC1 boundary);
   - goods of 30,001 g give 1500;
   - two lines (quantity 2 of 15,000 g and quantity 1 of 1 g... sum 30,001 g) give 1500, to show the sum of quantity times weight;
   - `orderTotals` of a 30,001 g order has `netCents` = goods + 1500 and the tax unchanged (no tax on shipping).
   Run: `bash scripts/test.sh`. Expected: the new cases fail (`shippingCents` is not exported).
2. Implement in `src/pricing/price.ts`: keep `SHIPPING_CENTS = 750` exported. Add `HEAVY_WEIGHT_GRAMS = 30000`, `HEAVY_SHIPPING_CENTS = 1500`, `export interface WeighedLine extends PricedLine { weightGrams: number }`, and `export function shippingCents(lines: WeighedLine[]): number` returning 1500 when the sum of `quantity * weightGrams` is strictly greater than 30000, else 750. Change `orderTotals(lines: WeighedLine[])` to start from `shippingCents(lines)` instead of the constant. `lineNetCents` and `lineTaxCents` keep `PricedLine`.
3. Task 1 changes a signature that Task 2 satisfies, so Tasks 1 and 2 are made and committed together (one commit), and the test run after that commit is the check: `bash scripts/test.sh`. Expected: passes for the price cases and for the callers of `orderTotals`.

Commit (Tasks 1 and 2): `Heavy orders pay 15.00 shipping: the rule and the weights`.

## Task 2: weights and invoice totals in the order store

Files: `src/orders/store.ts`, `test/orders.test.ts`, `test/orders-csv.test.ts`.

1. Test first:
   - in `test/orders.test.ts`, the test comparing `listLinesOf` output with `toEqual` expects a `weightGrams` on each line (the product's `weight_grams`);
   - in `test/orders-csv.test.ts`, the oracle `orderTotals(...)` gets `weightGrams` on its lines;
   - in `test/orders-csv.test.ts`, a new case: a heavy order invoiced before the change (its invoice row inserted directly with net = goods + 750) has the invoice's `totalCents` in the CSV `total` column, not the live total (AC3).
   Run: `bash scripts/test.sh`. Expected: fails (no `weightGrams` in the loaders; the invoiced case shows the live total).
2. Implement in `src/orders/store.ts`:
   - `OrderLine` gets `weightGrams: number`; `listLines` selects `p.weight_grams AS "weightGrams"` (it already joins `products`).
   - `listLinesOf` returns `WeighedLine` values: add `JOIN products p ON p.id = l.product_id` and select `p.weight_grams AS "weightGrams"`.
   - `listOrderExport` (CSV rows): join `products` for `weight_grams` in its lines query. Its `totalCents` stays `orderTotals(lines).totalCents` here; the invoice total for an invoiced order is added in Task 4, step 2.
3. Run `bash scripts/test.sh`. Expected: the `weightGrams` tests pass; the invoiced CSV case still fails and is fixed in Task 4.

Committed with Task 1 (see Task 1, step 3).

## Task 3: invoice shipping and the invoice totals of many orders

Files: `src/invoices/store.ts`, `test/invoices.test.ts`, new file `test/heavy-shipping.test.ts`.

1. Test first in `test/heavy-shipping.test.ts`:
   - `invoiceShippingCents(invoice, lines)` returns the invoice's `netCents` minus the sum of `lineNetCents` of the lines: a light invoice of 1000 net of goods and stored net 1750 gives 750; a heavy invoice of goods 1000 and stored net 2500 gives 1500.
   - a new loader `listInvoiceTotalsOf(pool, orderIds)` returns a `Map<orderId, Invoice>` with one query for the given orders, and an order with no invoice has no entry.
   Run: `bash scripts/test.sh`. Expected: fails (functions not exported).
2. Implement in `src/invoices/store.ts`:
   - `export function invoiceShippingCents(invoice: Totals, lines: PricedLine[]): number` = `invoice.netCents - lines.reduce((s, l) => s + lineNetCents(l), 0)`.
   - `export async function listInvoiceTotalsOf(pool, orderIds: number[]): Promise<Map<number, Invoice>>` with one `SELECT ${COLUMNS} FROM invoices WHERE order_id = ANY($1::int[])`; returns an empty map for an empty id list.
   - `createInvoice`: the totals come from `orderTotals(order.lines)` (already so; it now uses `shippingCents`).
   - `serviceRequest(pool, order, invoice | undefined, shippingCents: number)`: `shipping_cents` is the parameter. `createInvoice` passes `shippingCents(order.lines)`; `printableInvoice` passes `invoiceShippingCents(invoice, order.lines)`, after loading the order (it already does). Remove the `SHIPPING_CENTS` import here.
3. Run `bash scripts/test.sh`. Expected: passes; existing invoice tests keep their totals (light orders are unchanged).

Commit: `Heavy orders: invoice shipping derived from the stored net, invoice totals loader`.

## Task 4: the routes use the rule and the stored invoice totals

Files: `src/orders/routes.ts`, `src/invoices/routes.ts` (the invoice page route at line 43 already loads the order, so its lines are at hand), `test/heavy-shipping.test.ts`.

1. Test first in `test/heavy-shipping.test.ts`, using the existing app test helpers used in `test/orders.test.ts`:
   - a placed heavy order (30,001 g of goods, not invoiced) shows 15.00 shipping and its total on `GET /orders/:id`, and its row total in `GET /orders` and in `GET /api/orders.csv` (AC2);
   - a heavy order invoiced before the change: insert the invoice row directly with `net_cents` = goods + 750, the tax and total of that net, and the invoice-service stub returns totals computed from the `shipping_cents` it receives. Then `GET /orders/:id`, `GET /orders`, `GET /api/orders.csv` and the printed invoice show the invoice's totals; the request to the service carries `shipping_cents` 750 and `checkSameTotals` passes (AC3).
   Run: `bash scripts/test.sh`. Expected: fails.
2. Implement in `src/orders/routes.ts`:
   - `/orders` list: `listInvoiceTotalsOf` for the listed ids; each row's totals are the invoice's `netCents`, `taxCents`, `totalCents` when invoiced, else `orderTotals(lines)`. The sort uses the same totals (already passed through `sortOrders(rows, sort)`).
   - `/orders/:id`: `totals` = invoice totals when invoiced, else `orderTotals(order.lines)`; pass the shipping amount: `invoiceShippingCents(invoice, order.lines)` when invoiced, else `shippingCents(order.lines)`.
   - `listOrderExport` (`src/orders/store.ts`): call `listInvoiceTotalsOf` for the exported ids and use the invoice's `netCents`-based `totalCents` for an invoiced order (`invoices.total_cents`); a live order keeps `orderTotals(lines).totalCents`. This makes the Task 2 invoiced CSV case pass (AC3).
   - the CSV route uses that export.
3. Implement the invoice page route: load the order's lines and pass `invoiceShippingCents(invoice, lines)` to the page (AC2 printed invoice shows the Shipping row).
4. Run `bash scripts/test.sh`. Expected: the new tests pass.

Commit: `Heavy orders: order pages, list and CSV show the rule or the invoice totals`.

## Task 5: the Shipping row on the order and invoice pages

Files: `src/orders/pages.ts`, `src/invoices/pages.ts`, `test/orders.test.ts`, `test/heavy-shipping.test.ts`.

1. Test first: `test/orders.test.ts` test "shows the net with shipping, the tax and the total on every status" expects four rows for a light order: Net with shipping, Shipping, Tax, Total. Update its row regexes so the Net, Shipping, Tax and Total rows are adjacent (light orders: Shipping 7.50). Add to `test/heavy-shipping.test.ts`: the heavy order page and the printed invoice both show `<dt>Shipping</dt><dd>15.00</dd>`. Run: `bash scripts/test.sh`. Expected: fails.
2. Implement: `src/orders/pages.ts` and `src/invoices/pages.ts` take the shipping amount and render a Shipping row between "Net, with shipping" and Tax. The order list (`ordersPage`) shows only the total, no Shipping row.
3. Run `bash scripts/test.sh`. Expected: passes, including `test/invoice-service-down.test.ts` (its Net row is unchanged).

Commit: `Heavy orders: a Shipping row on the order and invoice pages`.

## Task 6: returns keep refunding lines only

Files: `test/returns-rules.test.ts` (no code change expected).

1. Exception to test-first: this is a regression pin, not new behaviour. The return refund code (`src/returns/refund.ts`) already ignores shipping and is not changed, so the test passes before and after the change. Add one assertion that a return of a heavy order's lines refunds the lines' price and tax only (AC5), using `lineNetCents` and `lineTaxCents` without a weight.
2. Run `bash scripts/test.sh`. Expected: passes with no change in `src/returns/**`.

Commit: `Returns of heavy orders refund the lines only`.

## Task 7: documentation

Files: `README.md` (line 55), `docs/api.md` (the CSV paragraph at line 166 and any shipping amount).

1. Exception to test-first: this task changes prose only, and no test reads it. Change "Shipping is 7.50 for each order, without tax." to say: 7.50 for an order whose goods weigh 30 kg or less, 15.00 for more than 30 kg (30,000 g), without tax.
2. Check `docs/api.md` for any shipping amount and update it the same way (the CSV paragraph at line 166 says the total includes shipping, which stays true).
3. Run `npm run build`. Expected: passes. Then `bash scripts/test.sh` to confirm nothing else changed. Expected: passes.

Commit: `Document the 30 kg shipping rule`.

## Task 8: the whole check

1. Run `bash scripts/test.sh`. Expected: all tests pass (type check, API and page tests, invoice service tests).
2. Run `npm run build`. Expected: passes.

No commit (nothing changed).

## Coverage of the acceptance criteria

- AC1 (rule, boundary 30,000 and 30,001 g): Task 1.
- AC2 (heavy, not invoiced: page, list, CSV, invoice with a Shipping row; list shows only total): Tasks 4 and 5.
- AC3 (heavy invoiced before the change keeps its totals everywhere, printed invoice sends 750): Tasks 3 and 4.
- AC4 (old invoices keep stored totals, shipping derived from stored net): Tasks 3 and 4.
- AC5 (returns refund lines only): Task 6.
