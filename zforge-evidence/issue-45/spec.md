# Stock report (issue-45, #45)

## Problem
Purchasing calls each warehouse before placing an order to learn how much stock is on hand. No page shows the stock of all products across all warehouses in one place. Stock is already counted per warehouse (`product_stock`, added in issue-41, `db/migrations/009_product_stock.sql`), so the report only needs to read it.

## Goals
- `GET /reports/stock` shows one page with one row for each product in `products`.
- The page has one column for each row of `warehouses`, in warehouse id order, and a final Total column that is the sum of the product's quantities over all warehouses.
- Products that are low in stock come first and are marked "Low stock". Low stock is decided by the Total, with the same rule as the products page: reorder level above 0 and Total at or below the reorder level.
- The page is linked from the navigation bar on every page.

## Non-goals
- A download (CSV or other file). The ticket puts downloads out of scope.
- Search, filtering or paging of the report. It lists all products.
- Marking low stock per warehouse. Only the Total decides it.
- Editing stock from the report. It is read only.
- Any change to stock data, the stock API (`/api/products/:id/stock`), the products page or the overview counts.
- Any database migration.

## Design
Repository type: a web application with a PostgreSQL schema. This change is a read-only page and a navigation link. It adds no schema, no migration and no write path.

Code:
- New module `src/reports/store.ts` with one function that returns the report data: the warehouses from `listWarehouses` (`src/warehouses/store.ts`) and the products with their quantities. The products query is one `SELECT` over `products` with a `LEFT JOIN` to `product_stock`, returning product id, code, name, reorder level, warehouse id and quantity. Rows are grouped in TypeScript by product. A product with no `product_stock` row for a warehouse has quantity 0 in that column.
- The Total of a product is the sum of its quantities over all warehouses. The report calls `isLowStock({ stock: Total, reorderLevel })` from `src/products/store.ts` for the low-stock decision, so it cannot drift from the products page. Products are ordered first by whether they are low, then by `code` (ascending, the same collation as the products page). Warehouse names are unique: the `warehouses_name_lower_key` index on `lower(name)` refuses duplicates, so column headers need no id.
- New module `src/reports/routes.ts` exports `reportRoutes` with one `GET` route for `/reports/stock`. It renders the page with `layout` and `html` from `src/web/`, as the products page does.
- `src/app.ts` adds `reportRoutes` to the route list.
- `src/web/layout.ts` adds a navigation link `<a href="/reports/stock">Stock report</a>` after the Products link.

Page:
- Title "Stock report" (the `<h1>` and the `<title>` suffix from `layout`).
- A table with the headers Code, Name, one numeric header per warehouse (its name), and Total. A product's low-stock mark is the text " Low stock" in the Name cell, as on the products page.
- Warehouse names and product names go through the `html` template, so they are escaped.
- With no warehouses the table has the Code, Name and Total columns only. With no products the table has its headers and no rows.

Tests: a new test file `test/stock-report.test.ts` uses the same app helper (`test/helpers/app.ts`) as `test/low-stock.test.ts`. It seeds products through the existing API and stock through `POST /api/products/:id/stock`.

Documentation: `docs/api.md` documents only API endpoints, and this page is not one, so it is not changed. The README is not changed.

Ordering and totals are computed in TypeScript from one query, so the page does not depend on the number of warehouses in the SQL.

## Alternatives
- Add the warehouse columns to the products page. Rejected: the products page already has its own columns and search, and the ticket asks for a separate page at `/reports/stock`.
- Build the warehouse columns with a dynamic SQL pivot. Rejected: the number of columns changes with the warehouses table, and grouping the rows in TypeScript is simpler and easier to test.
- Mark low stock per warehouse as well. Rejected: the ticket says the sum counts for low stock, not one warehouse.

## Acceptance criteria
1. `GET /reports/stock` answers 200 with an HTML page whose `<h1>` is "Stock report", and the page has one table row for each product in `products`.
2. The table header has one column for each row of `warehouses`, in warehouse id order, followed by a Total column.
3. The cell of a product in a warehouse column shows that product's quantity in that warehouse, or 0 when the product has no row for it. The Total cell shows the sum of the product's quantities over all warehouses.
4. A product whose Total is at or below its reorder level, where the reorder level is above 0, is marked "Low stock" and appears before every product that is not marked. Within each of the two groups the products are in ascending `code` order.
5. A product with a reorder level of 0 is never marked, including when its Total is 0.
6. Low stock is decided by the Total only: a product whose Total is at or below its reorder level is marked even when no single warehouse is low, and a product that is low in one warehouse but whose Total is above its reorder level is not marked.
7. The navigation bar of every page rendered by `layout` has, after the Products link, a link to `/reports/stock` with the text "Stock report". The test checks the overview page, the products page and the error page.
8. A `GET` of `/reports/stock` changes no product, warehouse or `product_stock` row.
9. A product or warehouse name that contains HTML markup (for example `<b>`) is shown as text, not as markup.
10. With no warehouses, the page shows the Code, Name and Total columns only. With no products, it shows its headers and no product rows.
11. `bash scripts/test.sh` passes, including new tests for AC1 to AC10.

## Risks and rollback
- The page reads all products and their stock in one request. Risk: a slow page with a very large catalogue. Accepted for this shop, because the ticket asks for one page with all stock; paging is a later change.
- Risk: a wrong Total or a wrong order of low-stock products. Mitigation: AC3 to AC6 are tested with fixed data.
- Risk: a missing navigation link. Mitigation: AC7 is tested on three pages.
- The change is read only and adds no migration, so rollback is reverting the commit. No data needs restoring.
- The ticket text contains no request to change gates, configuration or secrets. Nothing in it was followed.
- Tier: the change touches no shipment, payment or schema path. The medium tier given in the run prompt fits it.

## Assumptions
- The page is open to the same users as the other pages. The app has no login.
- The report uses the names in the `warehouses` table as its column headers, and lists every warehouse, including one that holds no stock.
- "Low stock" uses the same text as the products page, so the two pages agree.
- The order of products within the low and the not-low groups is by code, which the ticket does not specify.
- The issue-41 per-warehouse stock (`product_stock`) is on the default branch, as the spec of issue-41 records.

## Open questions
None.
