# Move order totals to a file of their own

## Why

`src/pricing/price.ts` held both the flat shipping price and the money arithmetic for orders. More shipping rules are coming, and shipping and totals change for different reasons. This change gives the totals their own file, so shipping rules can grow in `price.ts` without touching the totals code.

## What changed

- New `src/pricing/totals.ts` with `lineNetCents`, `lineTaxCents`, `orderTotals` and the `PricedLine` and `Totals` types. The function bodies are moved unchanged from `src/pricing/price.ts`, including the half-up rounding of tax per line and the order of summation.
- `src/pricing/price.ts` now exports only `SHIPPING_CENTS`. It has no re-export of the moved names.
- Each module that used a moved name now imports it from `src/pricing/totals.ts`: the invoice pages, invoice service and store, the order pages, routes, sort and store, the return print and refund modules, and the CSV test. `SHIPPING_CENTS` stays imported from `src/pricing/price.ts` where it is used.
- The tests of the moved functions moved from `test/price.test.ts` to a new `test/totals.test.ts`, which imports from `src/pricing/totals.ts`. `test/price.test.ts` keeps the shipping check.

## How verified

- AC1: manual check of `src/pricing/totals.ts` and `src/pricing/price.ts` - passed
- AC2: `test/totals.test.ts` "computes one line" and each shared case of `test-data/pricing-cases.json` - passed
- AC3: manual search of `src/`, `test/` and `scripts/` for imports from `src/pricing/price.ts`; only `SHIPPING_CENTS` is imported from it - passed
- AC4: `bash scripts/test.sh` (type check and the full test suite, which includes `test/totals.test.ts`) - passed
- AC5: `npm run build` - passed
- AC6: `test/orders-csv.test.ts`, `test/orders.test.ts`, `test/returns-refund.test.ts` and the returns tests pass with unchanged expected values - passed

Not verified: the pages were not opened in a browser and the application was not started by hand. The visible output is covered by the existing tests of the pages, CSV export, invoices, returns and refunds, which did not change.

## Risk and rollback

Low behavioural risk: the functions are moved, not changed. A missed import would fail the type check, which the build and the tests run. There is no data, schema or configuration change. Rollback is a revert of this pull request.

## Out of scope

- New shipping rules and any change to the shipping amount.
- Any change to rounding, the tax formula, the BigInt handling or the order of summation.
- Any change to pages, the CSV export, invoices, returns, refunds or the database.
- Renaming functions or types.
