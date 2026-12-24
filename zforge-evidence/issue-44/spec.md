# Warehouses: web page (issue-44, #44)

## Problem

Warehouses can only be seen through the API. The office has no page that shows the warehouses, the stock each one holds, or a way to add a warehouse or move pieces between them.

## Goals

- `GET /warehouses` shows one page that lists every warehouse (oldest first) and has a form to add a warehouse with a name and a city.
- `GET /warehouses/:id` shows one page for one warehouse: the products held there with their quantity, and a form to move pieces of one of those products to another warehouse.
- The form on `/warehouses` posts to `POST /warehouses` and, on success, redirects back to `/warehouses`.
- The form on `/warehouses/:id` posts to `POST /warehouses/:id/transfers` and, on success, redirects back to `/warehouses/:id`. The move uses the same transfer rules and transaction as `POST /api/transfers` (merged in issue-43).
- The navigation bar on every page links to `/warehouses` with the text "Warehouses".

## Non-goals

- Deleting or editing a warehouse (the ticket puts deletion out of scope; editing is not asked for).
- Any change to the API: `/api/warehouses` and `/api/transfers` keep their behaviour and answers.
- Any change to the schema, to `product_stock`, or to `products.stock`. No migration.
- Stock per warehouse as an overview of all warehouses (the stock report, issue-45, already exists).
- Search, filtering or pagination of the warehouse list or of a warehouse's products.
- Choosing the warehouse of an order (issue-42, owned by another part).

## Design

Repository type: a TypeScript web application with a PostgreSQL database. The page is rendered on the server with the shared `layout` and `html` helpers in `src/web/`, as the products and stock report pages are. No client-side code is added.

Code:

- New module `src/warehouses/pages.ts` builds the two pages (the page functions live there, not in `routes.ts`). The route module `src/warehouses/routes.ts` gains the page routes next to the existing `/api/warehouses` routes; `warehouseRoutes` keeps its export so `src/app.ts` needs no new registration.
- Store reads: the list uses `listWarehouses` from `src/warehouses/store.ts`. A new function `getWarehouse(pool, id)` in `src/warehouses/store.ts` returns one warehouse by id (an unknown id answers 404 `not_found` naming "Warehouse"). A second new function, `listWarehouseProducts(pool, id)`, returns the products of that warehouse: one `SELECT` joining `product_stock` to `products` where `product_stock.warehouse_id = $1`, ordered by product code, returning product id, code, name and quantity. Products with a row for the warehouse are listed, including those with quantity 0; the page shows them with 0.
- Add-warehouse form: `POST /warehouses` (form-encoded, `name` and `city`) reads the fields with `readWarehouse` (the existing form reader in `src/warehouses/store.ts`) and calls `addWarehouse`. A name clash answers the `name_taken` error page (the existing `failure` path renders `AppError` messages on HTML routes). Success redirects with 303 to `/warehouses`.
- Transfer form: `POST /warehouses/:id/transfers` (form-encoded, `productId`, `toWarehouseId`, `quantity`). A small adapter `fromTransferForm` in `src/warehouses/pages.ts`, like `fromForm` in `src/products/routes.ts`, maps `productId`, `toWarehouseId` and `quantity` through `formWhole` (the transfer reader `readTransfer` in `src/transfers/input.ts` accepts numbers only, not form strings). The handler then sets `fromWarehouseId` to the path `:id` as a number, after the spread of the form fields, so a posted `fromWarehouseId` cannot override it, and calls `readTransfer` on the result. Before `transferStock` (`src/transfers/store.ts`), the handler checks that the source and destination warehouses exist with `getWarehouse`; a missing one answers `notFound('Warehouse')` with the message "Warehouse not found" (the API field names are not shown on the page). Other failures (`not_enough_stock`, same warehouse, unknown product, destination cap) show the existing error page with the message from the store. Success redirects with 303 to `/warehouses/:id`.
- Form fields are read with the existing form helpers (`formWhole` in `src/http/input.ts` for the ids and quantity, `readText` for names), the same way `fromForm` in `src/products/routes.ts` reads its form.
- `src/web/layout.ts`: add `<a href="/warehouses">Warehouses</a>` after the Products link.
- The app's CSRF-style guard (`isForeign` in `src/app.ts`) already covers the new POST routes because it runs for every POST.

Page `/warehouses`:
- Title "Warehouses". A table with the headers Name, City, and each warehouse name is a link to `/warehouses/:id`.
- An "Add a warehouse" form with fields Name and City (`required`, `maxlength="100"`), as the products page's add form does.
- With no rows the table has its headers and no rows.

Page `/warehouses/:id`:
- Title is the warehouse name (for example "Main"), so the `<h1>` and the `<title>` show it. Warehouse names go through the `html` template, so they are escaped.
- A table with the headers Code, Name, Quantity. Product names are escaped as text. Products at quantity 0 are shown with 0.
- With no products in the warehouse, the table has its headers and no rows.
- A "Move pieces" form, shown only when the warehouse holds at least one product with a quantity above 0 and at least one other warehouse exists. It has a `select` of the products held in this warehouse with a quantity above 0 (value: product id, label: code and name; a product at 0 cannot be moved, so it is left out of the select but still shown in the table), a `select` of the other warehouses (value: id, label: name), a number input `quantity` with `min="1"`, `max="1000000"`, `required`, and a submit button. When no product here has a quantity above 0, the form is not shown and a short note says that no product can be moved from this warehouse. When there is no other warehouse, the form is not shown and a short note says so. A new warehouse with no products shows the first note, not an empty select.
- The form posts to `/warehouses/:id/transfers`.

Errors and ids:
- An `:id` that is not a positive whole number is never matched by the router (`findRoute`), so it answers 404 with the existing error page. An id with no warehouse row answers 404 `not_found` with the error page.

Tests: new `test/warehouses-page.test.ts` using `test/helpers/app.ts` and `test/helpers/database.ts`, like `test/stock-report.test.ts`:
- `GET /warehouses` lists `Main` (migration seed) and a warehouse added by the form; the add form posts and the new row appears.
- A duplicate name posted to the form answers the error page with the `name_taken` message, and adds no row; the same for a name that differs only in case (`main` for `Main`).
- A blank or whitespace-only name or city posted to the form answers the error page with the `invalid_input` message and adds no row.
- `GET /warehouses/:id` lists the products of that warehouse with their quantity, shows a product at quantity 0 with 0, and does not list products that have no row there.
- The move form on a warehouse whose products are all at quantity 0, and the move form on a new warehouse with no products, show the note instead of the form and no empty product select.
- A move posted to `/warehouses/:id/transfers` redirects to `/warehouses/:id`, and the counts change as in the API transfer tests; a move of more than the source holds shows the error page and changes nothing; a move to the same warehouse, and a move whose destination would exceed 1,000,000, show the error page and change nothing.
- An unknown warehouse id, and an id that is 0 or not a number, answer 404.
- A `GET` of `/warehouses` and of `/warehouses/:id` changes no warehouse, product or `product_stock` row.
- Names containing `<b>` are shown as text.
- The navigation link to `/warehouses` is present on the overview, products, warehouse, stock report and error pages.

Docs: `docs/api.md` documents only API endpoints, and these pages are not API endpoints, so it is not changed. The README is not changed.

Repository checks: `bash scripts/test.sh`, the type check and `npm run build` must pass.

## Alternatives

- A single-page warehouse view with all warehouses' stock in a grid: rejected; the ticket asks for one page per warehouse with its stock and a move form, and the stock report (issue-45) already gives the grid.
- A JavaScript form that posts to the JSON API: rejected; the app has no client-side code and the existing HTML forms post form-encoded data and redirect.
- Free-text product code in the move form: rejected in favour of a select of the products held in this warehouse, so the form cannot name a product with no stock there.
- Putting the transfer form on `/api/transfers` with a form-to-JSON bridge: rejected; the page posts its own route which reuses `transferStock`.

## Acceptance criteria

1. `GET /warehouses` answers 200 with an HTML page whose `<h1>` is "Warehouses", and the page has one row per warehouse in `warehouses`, ordered by id.
2. The `/warehouses` page has a form with the fields Name and City that adds a warehouse: a valid submission adds the row and redirects to `/warehouses`, and the new warehouse is listed.
3. A form submission on `/warehouses` whose name exists in any letter case (for example `main` for `Main`) shows the error page with the `name_taken` message and adds no row.
4. A form submission on `/warehouses` with an empty or blank name or city shows the error page with the `invalid_input` message and adds no row.
5. `GET /warehouses/:id` answers 200 with an HTML page whose `<h1>` is the warehouse name, listing every product held in that warehouse (every product with a `product_stock` row there, including those at quantity 0, shown with 0) with their code, name and quantity, and no other products.
6. An `:id` that names no warehouse, or is not a positive whole number, answers 404.
7. The "Move pieces" form on `/warehouses/:id` lists the products held in that warehouse with a quantity above 0 and the other warehouses, and posts to `/warehouses/:id/transfers` with `productId`, `toWarehouseId` and `quantity`. When no product in that warehouse has a quantity above 0, or there is no other warehouse, the form is not shown and a short note says why.
8. A valid move posted to `/warehouses/:id/transfers` redirects to `/warehouses/:id`, and lowers the source count and raises the destination count by the quantity, as `POST /api/transfers` does.
9. A move that the transfer rules refuse (more pieces than the source holds, the same warehouse, a destination above 1,000,000) shows the error page with the store's message, and changes no count.
10. Every page rendered by `layout` (overview, products, warehouses, warehouse, stock report, error page) has, after the Products link, a link to `/warehouses` with the text "Warehouses".
11. A `GET` of `/warehouses` or `/warehouses/:id` changes no warehouse, product or `product_stock` row.
12. A warehouse name or product name that contains HTML markup (for example `<b>`) is shown as text, not as markup.
13. `/api/warehouses` and `/api/transfers` answer as before, and `bash scripts/test.sh`, the type check and `npm run build` pass.

## Risks and rollback

- Risk: a move from the page and a move from the API race for the same rows. Mitigation: the page calls the same `transferStock` transaction with its row locks, so no new locking is added. No new race is introduced.
- Risk: the page shows a stale product list when a shipment changes stock between load and submit. Mitigation: the transfer re-reads the counts under lock and refuses with `not_enough_stock`; the page shows that message.
- Risk: a POST from another site. Mitigation: the existing `isForeign` check in `src/app.ts` applies to every POST, including the new forms.
- Risk: the ticket text has no instructions beyond the requirements; no instruction in the ticket asks to change gates, config or workflows, so none is applied.
- Tier: the change touches only `src/warehouses/`, `src/web/layout.ts` and tests, with no schema or config change, so medium fits. Nothing here looks riskier than medium.
- Rollback: revert the commit. The change adds routes and a nav link only; no data is written by the page except through the existing store functions, so reverting leaves the database as it is.

## Assumptions

- The migrations from issues 40 and 41 and the transfer route from issue 43 are on `main` and used as they are (the feature context lists them as merged).
- Form fields are posted as `application/x-www-form-urlencoded`, which `readFields` already handles for non-API POST routes.
- A product "held" in a warehouse means it has a `product_stock` row there. A row with quantity 0 is listed and shown with 0, so a product moved out completely stays visible; the product owner decided this (products with quantity 0 stay in the table and show 0).
- The move form offers only products with a quantity above 0, since a product at 0 cannot be moved.
- The page uses the warehouse name as its title, since names are unique.

## Open questions

None.
