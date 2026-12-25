# Plan: a draft without lines costs 0.00 (issue-102)

Tier: medium. Spec: `zforge-evidence/issue-102/spec.md`. Tasks: 4.

Acceptance criteria map: AC1 (empty order is 0.00, no shipping, on the order page and in the CSV) → tasks 1, 2 and 3. AC2 (orders with lines unchanged) → tasks 1, 2 and 3 (existing order-with-lines assertions). AC3 (page, CSV and invoice figures for orders with lines unchanged) → tasks 1, 3 and 4. Documentation → task 4.

Each task leaves the tree green: its tests and code change are committed together.

Commands used by every task: `bash scripts/test.sh` (expected: exit 0, all suites pass) and `npm run build` (expected: passes). `bash scripts/install.sh` is run only if dependencies are missing.

## Task 1: price an empty order at zero, with tests

Files: `src/pricing/price.ts`, `test/price.test.ts`

1. In `test/price.test.ts`, add to the `describe('pricing')` block after the `computes one line` test:

```ts
it('charges no shipping and no tax on an order without lines', () => {
  expect(orderTotals([])).toEqual({ netCents: 0, taxCents: 0, totalCents: 0 });
});

it('adds shipping once to an order with one line', () => {
  const totals = orderTotals([{ quantity: 1, unitPriceCents: 1000, taxRate: 2000 }]);
  expect(totals).toEqual({ netCents: 1750, taxCents: 200, totalCents: 1950 });
});
```

2. Run `bash scripts/test.sh` before the code change. Expected: the first new test FAILS (receives `750`); the second passes. This is the failing-first check; do not commit yet.
3. In `src/pricing/price.ts`, replace the body of `orderTotals` so shipping is added only with at least one line:

```ts
export function orderTotals(lines: PricedLine[]): Totals {
  const shipping = lines.length > 0 ? SHIPPING_CENTS : 0;
  const netCents = lines.reduce((sum, line) => sum + lineNetCents(line), shipping);
  const taxCents = lines.reduce((sum, line) => sum + lineTaxCents(line), 0);
  return { netCents, taxCents, totalCents: netCents + taxCents };
}
```

4. Keep `SHIPPING_CENTS = 750` and its export. Update its doc comment to say it is charged for each order with at least one line.
5. Run `bash scripts/test.sh`. Expected: passes, including the shared-fixture cases in `test/price.test.ts`, which stay unchanged. Note: `test/orders-csv.test.ts` line 134 may now fail; that is fixed in Task 2, so if it fails here, make the Task 2 edit in the same commit.
6. Run `npm run build`. Expected: passes.

Commit message: `Charge no shipping on an order without lines`

## Task 2: CSV and order page show 0.00 for an empty draft

Files: `test/orders-csv.test.ts`, `test/orders.test.ts`

1. In `test/orders-csv.test.ts` around line 134, change `totalCents: 750` to `totalCents: 0` for the draft row, and update the comment so it says an order with no lines has no shipping and a total of 0.
2. Keep the test named `formats an order with no lines as 7.50` (around line 74) and its `formatCents(750)` assertion unchanged: it only tests the formatter.
3. In `test/orders-csv.test.ts` around line 241, `expect(rows[2]![5]).toBe('7.50')`: row 2 is the draft created from the `QUOTED` fixture, which has no lines. Change the expectation to `'0.00'` and say so in the test comment.
4. Add a page-level check for AC1: in `test/orders.test.ts`, find the existing test that renders the order page for a draft, and add a case for a draft with no lines that asserts the page shows `0.00` for net, tax and total and no shipping amount of `7.50`. Use the same fixtures and helpers as the nearest existing draft-page test. Do not change the assertions for orders with lines (around lines 360 and 373). A search found no existing empty-order total assertion in `test/orders.test.ts`, so no change is needed there beyond the new case.
5. Run `bash scripts/test.sh`. Expected: passes.

Commit message: `Show 0.00 for an order without lines in the CSV and on the page`

## Task 3: regression check for orders with lines

Files: none changed unless a test is wrong.

1. Run `bash scripts/test.sh`. Expected: passes, and the order-with-lines figures are unchanged: net 2750 / tax 400 (`test/orders.test.ts` around line 360), net 775 / tax 3 / total 778 (around line 373), and total 1950 (`test/orders-csv.test.ts` around line 135).
2. Confirm `src/invoices/store.ts` still passes `SHIPPING_CENTS` to the invoice service for placed orders. Expected: no change to that file. Do not change `invoice-service/**` or `test-data/pricing-cases.json`.

No commit if nothing changed.

## Task 4: documentation

Files: `README.md`, `docs/api.md`

1. `README.md` line 55: change "Shipping is 7.50 for each order, without tax." to "Shipping is 7.50 for each order with at least one line, without tax. An order without lines costs 0.00."
2. `docs/api.md` around line 166 (the CSV `total` column, "the order total with shipping"): say shipping applies only to orders with at least one line.
3. Run `npm run build`. Expected: passes. Run `bash scripts/test.sh`. Expected: passes.

Commit message: `Document that shipping applies only to orders with lines`

## Out of scope

- `invoice-service/**`, `test-data/pricing-cases.json`, database, API shape, migrations, lifecycle and stock rules.
- No formatting step: zforge formats the change's files.
