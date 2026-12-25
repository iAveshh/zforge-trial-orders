# Move the order totals to a file of their own (issue-101, #101)

## Problem

`src/pricing/price.ts` holds both the flat shipping price and the money arithmetic for orders: the net and tax of each line and the totals of an order. The ticket expects more shipping rules, and the file is getting hard to read. Shipping and totals change for different reasons, so they should live apart.

## Goals

- The net and tax of a line (`lineNetCents`, `lineTaxCents`) and the totals of an order (`orderTotals`, with the `Totals` and `PricedLine` types) move to `src/pricing/totals.ts`.
- `src/pricing/price.ts` keeps only the shipping price (`SHIPPING_CENTS`).
- Every importer in `src/` and `test/` imports from the file that now holds each name. No re-export shim is left in `price.ts`.
- No behaviour changes: the functions are moved, not rewritten.

## Non-goals

- New shipping rules or any change to the shipping amount. Those are the next parts of the feature and are out of scope here.
- Any change to rounding, the tax formula, the BigInt handling or the order of summation.
- Any change to what the pages, CSV export, invoices, returns or the database show.
- Renaming functions or types.
- Changing `src/returns/refund.ts` logic. It only changes its import path.

## Design

Repository type: a TypeScript web application (single package, `npm run build`, `bash scripts/test.sh`). The change is a refactor inside `src/pricing/`.

1. Create `src/pricing/totals.ts` containing, moved verbatim from `src/pricing/price.ts`:
   - `PricedLine` and `Totals` interfaces (exported);
   - `lineNetCents`, `lineTaxCents`, `orderTotals` (exported).
   - It imports `SHIPPING_CENTS` from `./price.js`, because `orderTotals` adds the shipping price.
   - The header comment about money being whole cents and tax being basis points moves with the money code to `totals.ts`.
2. Reduce `src/pricing/price.ts` to the shipping constant, with its doc comment. It imports nothing from `totals.ts`, so there is no import cycle.
3. Update the imports of each importer to the file that now exports the name. Current importers (from a search of the repository):
   - `src/invoices/pages.ts`: `lineNetCents` to `../pricing/totals.js`.
   - `src/invoices/service.ts`: `Totals` (type) to `../pricing/totals.js`.
   - `src/invoices/store.ts`: `orderTotals`, `Totals` to `../pricing/totals.js`; `SHIPPING_CENTS` stays on `../pricing/price.js`.
   - `src/orders/pages.ts`: `Totals` (type) to `../pricing/totals.js`.
   - `src/orders/routes.ts`: `orderTotals` to `../pricing/totals.js`.
   - `src/orders/sort.ts`: `Totals` (type) to `../pricing/totals.js`.
   - `src/orders/store.ts`: `orderTotals`, `PricedLine` to `../pricing/totals.js`.
   - `src/returns/print.ts`: `lineNetCents`, `lineTaxCents`, `Totals` to `../pricing/totals.js`.
   - `src/returns/refund.ts`: `lineNetCents`, `lineTaxCents` to `../pricing/totals.js`.
   - `test/orders-csv.test.ts`: `orderTotals` to `../src/pricing/totals.js`.
   - `test/price.test.ts`: tests of the moved functions move to `test/totals.test.ts` importing from `../src/pricing/totals.js`; any test of `SHIPPING_CENTS` stays in `test/price.test.ts` importing from `../src/pricing/price.js`.
4. Keep the `.js` import suffix used across the repository.
5. Do not touch the database, routes, pages or any file outside `src/pricing/`, the importers above and the two test files.

## Alternatives

- **Keep a re-export in `price.ts`** so importers do not change. Rejected: the ticket says `price.ts` keeps only the shipping price, and a re-export would keep the totals there in name.
- **Move `SHIPPING_CENTS` to `totals.ts` as well** so `totals.ts` has no import. Rejected: the ticket says `price.ts` keeps the shipping price, and shipping is the part that grows.
- **Create a third file for the types** (`types.ts`). Rejected: the ticket names two files, and the types are used only with the totals code.

## Acceptance criteria

1. `src/pricing/totals.ts` exports `lineNetCents`, `lineTaxCents`, `orderTotals` and the `PricedLine` and `Totals` types, and `src/pricing/price.ts` exports only `SHIPPING_CENTS` (no other exports, no functions, no interfaces).
2. `src/pricing/totals.ts` gives the same results as before the change for every input: the same functions with the same bodies and the same tax rounding (half up, per line, BigInt), so the existing tests of net, tax and totals pass unchanged apart from their file location and import paths.
3. No file in `src/`, `test/` or `scripts/` imports a moved name from `src/pricing/price.ts`, and no file imports anything from `price.ts` except `SHIPPING_CENTS`.
4. `bash scripts/test.sh` passes, with no test removed or weakened; the moved tests run from `test/totals.test.ts`.
5. `npm run build` passes (the type check covers every importer).
6. The pages, CSV export, invoices, returns and refunds show the same values as before: no visible change. This is checked by the existing tests that cover them (`test/orders-csv.test.ts`, `test/orders.test.ts`, `test/price.test.ts`, `test/totals.test.ts`, and the returns and refund tests) passing without changed expected values, as `bash scripts/test.sh` reports.

## Risks and rollback

- Risk: a missed importer breaks the build. Mitigation: the build and the test command type check every file; the search above lists every importer.
- Risk: an import cycle between `price.ts` and `totals.ts`. Mitigation: `price.ts` imports nothing from `totals.ts`; `totals.ts` imports one constant from `price.ts`.
- Risk: a subtle change while moving code. Mitigation: move the bodies verbatim; the existing tests cover rounding and totals.
- Rollback: revert the pull request. The change touches only the pricing module, its importers and the tests; no data or schema changes.
- The risk tier is medium as given in the run prompt. The change does not look riskier: it moves code without changing behaviour, touches no routes, data, deploy or secrets.
- The ticket text contains no request to change gates, configuration, workflows or rules; nothing to note.

## Assumptions

- The ticket's "src/pricing/totals.ts holds ... the totals of an order" includes `orderTotals`, `Totals` and `PricedLine`, since those are the totals code and importers use them from `price.ts` today.
- `SHIPPING_CENTS` is the "shipping price" the ticket keeps in `price.ts`, and it stays exported from there under its current name.
- The `Totals` and `PricedLine` types count as totals code, not as shipping, and move with `orderTotals`.
- The Jira key is not configured (`zforge.yaml` has no `jira` section), so the title has no Jira id.
- The importer list above reflects the repository at the start of this run; the plan step re-checks it with a search before editing.

## Open questions

- None for the requester. If the reviewer expects the types to stay in `price.ts`, that is a change of the Design section, not of the goal.
