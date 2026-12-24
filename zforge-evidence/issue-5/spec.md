# Mark products that are low in stock (issue-5, #5)

## Problem

Each product has a reorder level, but nobody notices when its stock falls to or below that level. Whoever opens the products page cannot see what has to be ordered.

## Goals

- A product whose stock is at or below its reorder level shows the words `Low stock` in its row on the products page.
- A product with a reorder level of 0 is never marked, so it is never reported as needing a reorder.
- The overview page shows how many products are low in stock.

## Non-goals

- E-mails, notifications or automatic orders to suppliers (stated as out of scope in the ticket).
- Changing how stock, reorder levels or orders are stored or updated.
- Changing the JSON response of `GET /api/products` (no new field is added).

## Design

The rule is computed from existing columns (`products.stock`, `products.reorder_level`), so no migration is needed.

- `src/products/store.ts`: add a predicate `isLowStock(product)` returning `product.reorderLevel > 0 && product.stock <= product.reorderLevel`, used by the products page.
- `src/products/routes.ts`: in the products table, show `Low stock` in the row (in the name cell, as plain text) when `isLowStock` is true. Rows that are not low show nothing extra. The add-product form is unchanged.
- `src/web/overview.ts`: add one count to the existing counts query, `(SELECT count(*) FROM products WHERE reorder_level > 0 AND stock <= reorder_level) AS low_stock`, and one `Low stock` entry in the overview `dl`, linking to `/products`. This is the only place the overview count is computed.
- The predicate in TypeScript and the SQL condition in the overview must match. Tests run both against the same fixtures: the page and the overview count must report the same products.
- Tests: unit tests for the predicate; integration tests against the database for the page marker, the overview count and the zero reorder level case. The existing test helpers are used; no new services are needed.
- The page keeps its existing layout on narrow screens; the marker is plain text inside an existing cell, so no column is added. The marker is text, not colour alone, so it is readable without colour and is reachable by keyboard and screen readers as normal page text.

Repository type: a TypeScript back-end and server-rendered web application with a PostgreSQL database. Back-end and API: no schema change and no migration, the JSON API is unchanged, so the change is backward compatible and needs no feature flag. Front-end: the marker is plain text in an existing row, and the check covers keyboard reachability and browser support of plain text in the existing page (no new script or styling). No new dependency and no deployment change.

## Alternatives

- Store a `low_stock` boolean column updated on every stock change. Rejected: it duplicates data that can be derived, and it needs a migration and changes to every stock update path.
- Compute the flag in the page only and count it in JavaScript from the product list. Rejected: the overview would need to load every product; a SQL count is simpler and keeps the two views consistent.
- Add a CSS-only highlight without the words `Low stock`. Rejected: the acceptance criteria require the words in the row, and text also works without colour.

## Acceptance criteria

1. A product whose stock is at or below its reorder level (reorder level greater than 0) has the words `Low stock` in its row on the products page.
2. A product whose stock is above its reorder level has no `Low stock` text in its row.
3. A product with a reorder level of 0 never shows `Low stock`, even when its stock is 0.
4. The overview page shows a `Low stock` entry whose value is the number of products that are low in stock under the same rule as criterion 1 and 3.
5. Changing a product's stock or reorder level changes what the products page and the overview show without any other step.
6. The JSON response of `GET /api/products` is unchanged.
7. The automated tests for criteria 1 to 4 pass with `bash scripts/test.sh`, and `npm run build` succeeds.

## Risks and rollback

- Risk: the page and the overview disagree if the predicate and the SQL condition differ. Mitigation: the two must match by construction and are tested against the same fixtures (see Design).
- Risk: the count query runs on every overview load. It is one more count over the products table, which is small for this client; no index is added. Monitoring: none is added beyond the existing request logs.
- Risk: layout on narrow screens. The marker is text inside an existing cell, so no column is added.
- Rollback: revert the commit. No data is changed, so nothing needs to be restored.
- The ticket contained no instructions beyond its requirements; nothing in it asked to change gates, config or secrets.

## Assumptions

- The reorder level and stock are whole numbers (the database enforces `integer`, and the form reads whole numbers), so "at or below" is a plain `<=` comparison.
- The `Low stock` entry on the overview is placed after `Products` in the list, which is where it reads with the product count.
- A product with stock below zero cannot exist (the database checks `stock >= 0`), so no negative case is needed.

## Open questions

- None for the spec. If the requester wants the count on the overview to link to a filtered list, that is a follow-up and not part of this change.
