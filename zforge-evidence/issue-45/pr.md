# Stock report (issue-45)

## Why
Purchasing calls each warehouse before an order to learn the stock. A single page with the stock of every product in every warehouse, and the total, replaces those calls.

## What changed
Planned: a read-only page at `/reports/stock` with one row per product, one column per warehouse and a Total column. Products that are low in stock (by the Total) come first and are marked. A navigation link to the page is added. No migration and no write path.

## How verified
Not built yet. The plan is to test the page with `test/stock-report.test.ts` (rows, warehouse columns, totals, low-stock order and marks, escaping, empty cases, read only, navigation link) and to run `bash scripts/test.sh`.

## Risk and rollback
Read only; no schema change. Rollback is reverting the commit.

## Out of scope
Downloads (CSV or other files), search and paging of the report, per-warehouse low-stock marks, and any change to stock data, the stock API or the products page.
