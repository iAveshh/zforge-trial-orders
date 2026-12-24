# Stock report

## Why
Purchasing calls each warehouse before placing an order to learn how much stock is on hand. No page showed the stock of every product across all warehouses in one place. This page shows it in one table.

## What changed
- A read-only page at `GET /reports/stock` titled "Stock report". It has one row per product in the catalogue, with the code, the name, one numeric column per warehouse (in warehouse id order) and a Total column.
- The Total is the sum of the product's quantities over all warehouses. A product with no stock row for a warehouse shows 0 in that column.
- Products that are low in stock come first, each marked "Low stock" in its name cell. Low stock is decided by the Total, with the same rule as the products page: reorder level above 0 and Total at or below the reorder level. Within the low group and within the other group, products are in code order.
- A "Stock report" link in the navigation bar, after the Products link, on every page.
- The report code is in a new `src/reports` module: a store function that reads the warehouses and one product-with-stock query, and a route that renders the page with the shared layout. Names are escaped as text.
- No schema change, no migration, no write path. The stock API, the products page and the overview are unchanged.

## How verified
- AC1: test/stock-report.test.ts "answers 200 with the title and one body row per product" - passed
- AC2: test/stock-report.test.ts "has the headers Code, Name, one per warehouse in id order, then Total" - passed
- AC3: test/stock-report.test.ts "shows the quantity per warehouse, 0 where there is no row, and the sum as Total" - passed
- AC4: test/stock-report.test.ts "puts low products first, in code order within the group, and marks only them" - passed
- AC5: test/stock-report.test.ts "puts low products first, in code order within the group, and marks only them" (product with reorder level 0 is not marked) and test/stock-report.test.ts "does not mark a product with reorder level 0 and Total 0" - passed
- AC6: test/stock-report.test.ts "puts low products first, in code order within the group, and marks only them" (Total 12 above level 10 is not marked though each warehouse is below it) - passed
- AC7: test/stock-report.test.ts "links to the report from the navigation after the Products link on every page" (overview, products and error page) - passed
- AC8: test/stock-report.test.ts "changes no stock, product or warehouse rows" - passed
- AC9: test/stock-report.test.ts "shows product and warehouse text escaped, not as markup" - passed
- AC10: test/stock-report.test.ts "has only Code, Name and Total as headers when there are no warehouses" and "has headers and no body rows when there are no products" - passed
- AC11: `bash scripts/test.sh` (type check and the full test suite, including the new tests) and `npm run build` - passed

Manual checks: none. The page was checked through the test application only, not in a browser against a running server.

Not verified: how the page looks in a browser, and how it performs with a very large catalogue (the spec accepts reading all rows in one request for this shop).

## Risk and rollback
The change is read only and adds no migration. Rollback is reverting the commit; no data needs restoring.

## Out of scope
- A download (CSV or other file) of the report.
- Search, filtering or paging of the report.
- Low-stock marks per warehouse. Only the Total decides the mark.
- Editing stock from the report.
- Any change to stock data, the stock API, the products page or the overview counts.
