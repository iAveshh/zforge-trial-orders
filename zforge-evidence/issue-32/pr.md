# Returns report by product

## Why
Purchasing wants to know which products come back often. The returns are only visible one order at a time, so this change adds a page that totals them per product.

## What changed
- Planned: new page `GET /reports/returns` with one row per product that has returns: unopened pieces, damaged pieces and the refund total.
- Planned: the rows are ordered by returned pieces, most first.
- Planned: the refund total uses the same pricing rule as `GET /api/orders/:id/returns`.
- Planned: a `Returns report` link in the navigation after the stock report.
- No schema change and no API change.

## How verified
Not built yet. The plan is to test each acceptance criterion with `test/returns-report.test.ts` and run `bash scripts/test.sh` and `npm run build`.

## Risk and rollback
Read-only change with no migration. Rollback is a revert of the route, the store function and the navigation link; no data changes.

## Out of scope
Charts, downloads, CSV or JSON output, date filters, per-order drill-down, and changes to how returns are recorded or refunded.
