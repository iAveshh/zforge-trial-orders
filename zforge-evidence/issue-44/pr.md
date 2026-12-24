# Warehouses: web page (issue-44)

## Why

The office can see warehouses and their stock only through the API. This change adds pages for it: a list of warehouses with a form to add one, and a page per warehouse with its stock and a form to move pieces to another warehouse.

## What changed

- Planned: `GET /warehouses` lists the warehouses and has a form to add one; `GET /warehouses/:id` lists the products held there with their quantity (products at 0 shown with 0) and has a form that moves pieces to another warehouse through the existing transfer rules. The move form offers only products with a quantity above 0, and shows a short note instead of the form when no product there can be moved or no other warehouse exists.
- Planned: a "Warehouses" link in the navigation bar after the Products link.
- Planned: no schema change, no migration, no API change.

## How verified

Not built yet. Planned: tests in `test/warehouses-page.test.ts` for the list, the add form, the duplicate and blank name refusals, the warehouse page, the move form (success, refusal and the note when no product can be moved), the 404 for an unknown id, escaping of markup, and the navigation link on each page; then `bash scripts/test.sh`, the type check and `npm run build`.

## Risk and rollback

Low to medium: the change adds read pages and two form posts that reuse the existing store and transfer functions. No data format changes. Rollback is a revert of the commit; no data is written except through the existing store functions.

## Out of scope

- Deleting or editing a warehouse.
- Any change to the API, the schema or `products.stock`.
- Search or pagination of the warehouse list or of a warehouse's products.
- Choosing the warehouse of an order (issue-42).
