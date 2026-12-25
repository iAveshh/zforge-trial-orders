# Move the order totals to a file of their own

## Why

`src/pricing/price.ts` holds the shipping price and the order totals. More shipping rules are coming, and the file is getting hard to read. This change gives the totals a file of their own, so shipping rules can grow in `price.ts` without touching the totals code.

## What changed

Planned, not built yet:

- New `src/pricing/totals.ts` with `lineNetCents`, `lineTaxCents`, `orderTotals` and the `PricedLine` and `Totals` types, moved unchanged from `src/pricing/price.ts`.
- `src/pricing/price.ts` keeps only `SHIPPING_CENTS`.
- Imports updated in the modules that use the totals code, and in the two test files that cover them.

## How verified

Not built yet. The plan is to run `bash scripts/test.sh` and `npm run build`, check that no file imports a moved name from `price.ts`, and check the pages, CSV export, invoices and refunds against the existing tests and the running application.

## Risk and rollback

Low behavioural risk: the functions are moved, not changed. A missed import breaks the type check, which the build and tests catch. Rollback is a revert of this pull request; no data or schema changes.

## Out of scope

- New shipping rules or any change to the shipping amount.
- Any change to rounding, tax or the order of summation.
- Any change to pages, CSV, invoices, returns or the database.
