# Warehouses page: list, add and move pieces

## Why

Warehouses could only be seen through the API. The office had no page to see the warehouses, the stock each one holds, or to add a warehouse or move pieces between warehouses.

## What changed

- `GET /warehouses` shows every warehouse, oldest first, with a form to add one (name and city). The form posts to `POST /warehouses` and redirects back to the list on success. A name that exists in any letter case, or a blank name or city, shows the error page.
- `GET /warehouses/:id` shows one warehouse: its name as the title, the products held there with their code, name and quantity (products at quantity 0 are shown with 0), and a "Move pieces" form. An id that names no warehouse, or is not a positive whole number, answers 404.
- The move form lists the products in that warehouse with a quantity above 0 and the other warehouses. It posts to `POST /warehouses/:id/transfers`, which uses the same transfer rules and transaction as `POST /api/transfers`. On success it redirects back to the warehouse page. When no product can be moved, or there is no other warehouse, the form is replaced by a short note.
- The navigation bar on every page has a "Warehouses" link after "Products".
- New page code is in `src/warehouses/pages.ts`; the routes are in `src/warehouses/routes.ts`; two read functions are in `src/warehouses/store.ts`.

No API response changes. No schema, migration or stored data changes.

## How verified

Test command `bash scripts/test.sh` (type check and the full test suite) and `npm run build` both exit 0.

- AC1: test/warehouses-page.test.ts "answers 200 with the title, the headers and the warehouses in id order, Main first (AC1)" - passed
- AC2: test/warehouses-page.test.ts "adds a warehouse from the form, redirects to the list and lists it (AC2)" - passed
- AC3: test/warehouses-page.test.ts "refuses a name that exists in another letter case with 409 and adds no row (AC3)" - passed
- AC4: test/warehouses-page.test.ts "refuses a blank name or city with 400 and adds no row (AC4)" - passed
- AC5: test/warehouses-page.test.ts "answers 200 with the name as title and heading, and the headers Code, Name, Quantity (AC5)" and "lists exactly the products with a row in the warehouse, quantity 0 shown as 0 (AC5)" - passed
- AC6: test/warehouses-page.test.ts "answers 404 with Warehouse not found for an unknown id, and the router refuses malformed ids (AC6)" - passed
- AC7: test/warehouses-page.test.ts "shows the move form with only the products above 0 and the other warehouses (AC7)", "says no product can be moved, and shows no move form, when no product is above 0 (AC7)", "says there is no other warehouse when a product is above 0 and no other warehouse exists (AC7)" - passed
- AC8: test/warehouses-page.test.ts "moves the pieces, redirects to the warehouse page and changes both counts (AC8)" - passed
- AC9: test/warehouses-page.test.ts "refuses more than the source holds with 409 and changes nothing (AC9)", "refuses the same warehouse with 400 and changes nothing (AC9)", "refuses a destination that would hold more than 1000000 with 400 and changes nothing (AC9)" - passed
- AC10: test/warehouses-page.test.ts "links to the warehouses from the navigation after the Products link on every page (AC10)"; test/stock-report.test.ts navigation test (updated for the new link) - passed
- AC11: test/warehouses-page.test.ts "changes no product, warehouse or stock row on the two GET pages (AC11)" - passed
- AC12: test/warehouses-page.test.ts "shows a name with markup escaped, not as markup (AC12)" and "shows the warehouse and product names escaped, not as markup (AC12)" - passed
- AC13: the existing API tests (test/warehouses.test.ts, test/transfers.test.ts) pass unchanged, with the test command and build exit 0 - passed

Not verified: no manual check in a browser; the pages were checked through the HTTP tests only.

## Risk and rollback

- Risk: a move from the page and a move from the API for the same rows. The page calls the same `transferStock` transaction, so it uses the same row locks; no new locking is added.
- Risk: the product list can be stale when stock changes between load and submit. The transfer re-reads the counts under lock and refuses with `not_enough_stock`, which the page shows.
- Risk: a POST from another site. The existing origin check in `src/app.ts` covers every POST, including the new forms.
- Rollback: revert the change. It adds routes and a navigation link only; the page writes nothing except through the existing store functions.

## Out of scope

- Deleting or editing a warehouse.
- Search, filtering or pagination of the warehouse list or of a warehouse's products.
- Choosing the warehouse of an order.
- Any change to the API, the schema or `product_stock`.
