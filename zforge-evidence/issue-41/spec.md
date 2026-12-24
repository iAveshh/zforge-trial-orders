# Warehouses: stock for each warehouse (issue-41, #41)

## Problem
We cannot say how many pieces of a product are in each warehouse. Today a product has one `stock` number in `products` (`db/migrations/001_catalogue.sql`), and the warehouses table added in issue-40 is not connected to it. This part makes stock a count per warehouse. Choosing the warehouse of an order is a later part.

## Goals
- Stock is counted per product and per warehouse, using the warehouses table from issue-40.
- `GET /api/products/:id/stock` returns `{ "stock": [{ "warehouseId", "name", "quantity" }] }` with one entry for every warehouse, including warehouses with quantity 0.
- `POST /api/products/:id/stock` with `{ "warehouseId", "quantity" }` sets the counted quantity of that product in that warehouse (an absolute count, not a delta).
- Existing stock moves to the Main warehouse. The stock entered for a new product goes to Main too.
- The `stock` of a product in the API and on the product pages is the sum over all warehouses.
- Orders keep taking their stock from Main, at shipment, until the warehouse of an order is chosen.

## Non-goals
- Choosing the warehouse of an order (a later part). Shipment keeps taking stock only from Main.
- Dropping `products.stock`. It stays in the database in this change (see Design); its removal belongs to the order-warehouse part.
- Transfers between warehouses, stock history or movement logs.
- Changing the warehouses table or its API from issue-40.
- Changing the low-stock rule beyond reading the summed stock.

## Design
Schema (new migration `008_product_stock.sql`, after `007_warehouses.sql`):
- New table `product_stock (product_id integer references products(id), warehouse_id integer references warehouses(id), quantity integer not null check (quantity >= 0), primary key (product_id, warehouse_id))`.
- Backfill: one row per existing product for the Main warehouse, quantity = `products.stock`. The migration first checks that exactly one warehouse has `lower(name) = 'main'`, and fails if not, so no stock can be lost silently.
- A post-migration check in the same migration: the sum of the old `products.stock` values equals the sum of the new Main rows, or the migration fails.
- `products.stock` is kept, unchanged, and no code reads or writes it after this change. This is an expand step: nothing is destroyed here, and the old column can be dropped in a later part once the order-warehouse part is done.
- Down migration `008_product_stock.down.sql`: restores `products.stock` from the Main rows and drops `product_stock`. Rolling back the code alone is not enough, so the down migration is the documented rollback.

Code:
- `src/products/store.ts`: `stock` on a product becomes `coalesce((SELECT sum(quantity) FROM product_stock WHERE product_id = products.id), 0)`. `isLowStock` reads this sum.
- `src/web/overview.ts`: the low-stock count uses the same sum (it currently reads `products.stock` directly).
- Readers to check and change, to be confirmed by a grep of `src/`, `db/` and `scripts/` for `stock` before build: `src/products/routes.ts` (list and detail pages), `src/products/store.ts`, `src/web/overview.ts`, `src/orders/store.ts` (`shipOrder`), `src/seed.ts`. Any other hit is changed too, and the grep result is listed in the plan.
- New stock endpoints in `src/products/routes.ts`. The GET reads one row per warehouse with a LEFT JOIN from `warehouses`. The POST is a single statement `INSERT ... ON CONFLICT (product_id, warehouse_id) DO UPDATE SET quantity = EXCLUDED.quantity`, with no read-then-write. A count that races a shipment may overwrite its decrement; this is documented, and a test covers a POST racing a shipment.
- `addProduct` (`src/products/store.ts`): the product insert and the Main row insert run in one transaction (`inTransaction`). The Main id is looked up inside it. If the product insert conflicts and inserts no row, no Main row is written.
- `shipOrder` (`src/orders/store.ts`, around line 200): the conditional decrement `UPDATE product_stock SET quantity = quantity - $n WHERE product_id = $1 AND warehouse_id = <Main id> AND quantity >= $n` replaces the decrement of `products.stock`. The not-enough-stock message says "in Main", and its stock number is read from the Main row, so it matches what the order checks. An order can be refused at shipment with `not_enough_stock`; it is not refused at placement by this change.
- Lock order in the shipment path is unchanged.
- `src/seed.ts`: seeded products get their stock in the Main row (and keep `products.stock` consistent during the expand step).

Errors (existing `src/http/errors.js` conventions):
- Unknown product: 404. Checked first, so an unknown product wins over an unknown warehouse.
- Unknown `warehouseId`: 400 with a field error on `warehouseId`. A foreign-key violation (SQLSTATE 23503) raised by a race is mapped to the same 400, never a 500.
- `quantity` missing, not a whole number, below 0 or above 1,000,000: 400 with a field error (the bounds of today's product stock).

Delete behaviour: a grep for product or warehouse delete routes is part of the plan. If none exist, no cascade is needed; if one exists, its behaviour for `product_stock` is decided in the plan.

Documentation: update `docs/api.md` with the two endpoints and the error cases.

Repository type: a web API with a PostgreSQL schema; the design covers the migration, the API and the pages.

## Alternatives
- Drop `products.stock` in this change. Rejected: a destructive step with no safe rollback, and the order path is still on Main.
- Keep `products.stock` as the Main stock and add a table for the other warehouses. Rejected: two places hold stock, and every reader must know which one applies.
- Store a delta per movement and derive the count. Rejected for this part: the ticket asks for a counted value, and movement history is out of scope.
- Make `products.stock` a generated copy of the sum. Rejected: a trigger or sync adds hidden behaviour.

## Acceptance criteria
1. `GET /api/products/:id/stock` returns one entry for every row of `warehouses`, in warehouse id order, each with `warehouseId`, `name` and `quantity`; a warehouse without a count shows `quantity` 0.
2. `POST /api/products/:id/stock` with `{ "warehouseId": 2, "quantity": 40 }` sets the quantity of product `:id` in warehouse 2 to 40, replacing any earlier count, and returns the updated entry.
3. A `POST` for an unknown product returns 404; a `POST` for an unknown `warehouseId` returns 400 with an error on `warehouseId`; neither changes any stock.
4. A `POST` with a `quantity` that is missing, not a whole number, below 0 or above 1,000,000 returns 400 and changes no stock.
5. The migration `008_product_stock` fails, and changes nothing, when there is not exactly one warehouse named Main; on success every product's old `products.stock` equals its Main row in `product_stock`, and no product has stock in another warehouse.
6. The down migration restores `products.stock` from the Main rows and removes `product_stock`, and the schema is then the same as before `008`.
7. Creating a product with a stock value stores that value in the Main row; if the product insert inserts no row, no stock row is written.
8. The `stock` of a product in `GET /api/products` and `GET /api/products/:id`, and on the product pages, equals the sum of its `product_stock` rows.
9. The low-stock flag and the low-stock count on the overview use the summed stock.
10. Shipping an order takes its quantities from the Main row only; an order that asks for more than the Main row holds is refused at shipment with `not_enough_stock` (message says "in Main") and changes no stock.
11. A `POST` that races a shipment on the same product and warehouse leaves the row consistent (no negative quantity, no lost update beyond the documented absolute-count overwrite), and a test covers it.
12. No code path reads or writes `products.stock` after this change, except the migration and the down migration.
13. `docs/api.md` documents both stock endpoints and their error cases.
14. `bash scripts/test.sh` passes, including new tests for AC1 to AC11.

## Risks and rollback
- The migration backfills stock. Risk: a wrong or missing Main row loses counts. Mitigation: AC5 (the migration refuses to run without exactly one Main row and checks the totals). Rollback: the down migration (AC6), run with the code revert. The column is kept, so the rollback does not depend on data that the migration removed.
- Old and new instances running at the same time: the old code still reads `products.stock`, which stays in place, so a rolling deploy is safe. Old code shipping an order would not update `product_stock`; for that reason, do not deploy the new code without a deploy that stops old instances first, or accept a short window (to be decided in the plan).
- Shipment is a money-adjacent path. Risk: a race that oversells Main, or a count that overwrites a shipment's decrement. Mitigation: the conditional `UPDATE` (AC10), the race test (AC11), and the documented absolute-count behaviour.
- Stock readers: a missed reader shows wrong stock. Mitigation: the grep gate in Design; AC8 and AC9 check the API and the pages.
- Tier: the change touches a shipment path and a schema migration. The spec recommends `risk:high` so a reviewer looks at the migration and the shipment path. The workflow decides the final tier from the labels; medium is what the run prompt gives.
- No text in the ticket asked to change gates, config or secrets; none was followed.

## Assumptions
- A "count" in `POST` means the absolute quantity (the ticket says "sets the counted stock").
- Unknown product returns 404 and invalid input returns 400, following the existing API error style.
- Stock bounds match today's product stock bounds (0 to 1,000,000).
- Warehouse ids in the POST body are the ids of the issue-40 warehouses table.
- `products.stock` is kept in this change; its removal is a later part.

## Open questions
- Should a `POST` for a product and warehouse that has no row create one? The spec assumes yes (an upsert).
- Should the old instances be stopped before the new code deploys, or is a short window acceptable? The plan decides this; the spec assumes a short window is acceptable only if the deploy is one step.
