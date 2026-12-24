# Warehouses: stock for each warehouse (issue-41, #41)

## Problem
We cannot say how many pieces of a product are in each warehouse. Today a product has one `stock` number in `products` (`db/migrations/001_catalogue.sql`), and the warehouses table added in issue-40 (`db/migrations/007_warehouses.sql`) is not connected to it. This part makes stock a count per warehouse. Choosing the warehouse of an order is a later part.

## Goals
- Stock is counted per product and per warehouse, using the warehouses table from issue-40.
- `GET /api/products/:id/stock` returns `{ "stock": [{ "warehouseId", "name", "quantity" }] }` with one entry for every warehouse, including warehouses with quantity 0.
- `POST /api/products/:id/stock` with `{ "warehouseId", "quantity" }` sets the counted quantity of that product in that warehouse (an absolute count, not a delta).
- Existing stock moves to the Main warehouse. The stock entered for a new product goes to Main too.
- The `stock` of a product in the API (`GET /api/products`, and the answer of `POST /api/products`) and on the product list page `/products` is the sum over all warehouses.
- Orders keep taking their stock from Main, at shipment, until the warehouse of an order is chosen.

## Non-goals
- Choosing the warehouse of an order (a later part). Shipment keeps taking stock only from Main.
- Dropping `products.stock`. It stays in the database in this change (see Design); its removal belongs to the order-warehouse part.
- A product detail API or page. `GET /api/products/:id` and a product detail page do not exist and are not added here.
- Transfers between warehouses, stock history or movement logs.
- Changing the warehouses table or its API from issue-40.
- Changing the low-stock rule beyond reading the summed stock.
- The Returns part (#28, pull request 60). It writes stock through the new table once it is built on this change; this change does not write Returns code.

## Design
Migration numbering: the migration is `009_product_stock.sql`. The numbers 005 to 008 are given out to other changes and merged or land first, so a gap at 008 in this branch is expected. The migration runner (`src/db/migrate.ts`) accepts only `NNN_name.sql` with one file per number, so there is no down migration file; the rollback is SQL in "Risks and rollback".

Schema (new migration `009_product_stock.sql`, after `007_warehouses.sql`):
- New table `product_stock (product_id integer references products(id), warehouse_id integer references warehouses(id), quantity integer not null check (quantity >= 0), primary key (product_id, warehouse_id))`.
- Backfill: one row per existing product for the Main warehouse, quantity = `products.stock`. The migration first checks that exactly one warehouse has `lower(name) = 'main'`, and fails if not, so no stock can be lost silently.
- A post-backfill check in the same migration: the sum of the old `products.stock` values equals the sum of the new Main rows, or the migration fails.
- `products.stock` is kept (the column stays `NOT NULL`) and gets `DEFAULT 0`, so an insert that does not name the column succeeds. No code reads or writes it after this change, so its values stay as they were at migration time and are no longer maintained. This is an expand step: nothing is destroyed here, and the old column can be dropped in a later part once the order-warehouse part is done.

Code:
- `src/products/store.ts`: `stock` on a product becomes `coalesce((SELECT sum(quantity) FROM product_stock WHERE product_id = products.id), 0)`. `isLowStock` reads this sum.
- `src/web/overview.ts`: the low-stock count uses the same sum (it currently reads `products.stock` directly).
- Readers and writers to check and change, to be confirmed by a grep of `src/`, `db/` and `scripts/` for `stock` before build: `src/products/routes.ts` (list page and the stock endpoints), `src/products/store.ts`, `src/web/overview.ts`, `src/orders/store.ts` (`shipOrder`), `src/seed.ts`. Any other hit is changed too, and the grep result is listed in the plan. The grep must also find any code that writes `products.stock` (for example an `UPDATE products SET stock` in an unmerged or merged part); such a hit is moved to `product_stock` or it blocks the change (criterion 12).
- New stock endpoints in `src/products/routes.ts`. The GET reads one row per warehouse with a LEFT JOIN from `warehouses`. The POST is a single statement `INSERT ... ON CONFLICT (product_id, warehouse_id) DO UPDATE SET quantity = EXCLUDED.quantity`, with no read-then-write. A count that races a shipment may overwrite its decrement; this is documented, and a test covers a POST racing a shipment.
- `addProduct` (`src/products/store.ts`): the product insert no longer names the `stock` column (it takes the default 0), and the product insert and the Main row insert run in one transaction (`inTransaction`). The Main id is looked up inside it. If the product insert conflicts and inserts no row, no Main row is written.
- `shipOrder` (`src/orders/store.ts`, around line 200): the conditional decrement `UPDATE product_stock SET quantity = quantity - $n WHERE product_id = $1 AND warehouse_id = <Main id> AND quantity >= $n` replaces the decrement of `products.stock`. The not-enough-stock message says "in Main", and its stock number is read from the Main row, so it matches what the order checks. An order can be refused at shipment with `not_enough_stock`; it is not refused at placement by this change.
- Lock order in the shipment path is unchanged.
- `src/seed.ts`: seeded products get their stock in the Main row only; the seed does not write `products.stock`.

Errors (existing `src/http/errors.js` conventions, as in the errors table of `docs/api.md`, where an unknown id in a body is `not_found`):
- Unknown product: 404 `not_found`. Checked first, so an unknown product wins over an unknown warehouse.
- Unknown `warehouseId`: 404 `not_found`, with a message that names the field `warehouseId`. Errors carry only a code and a message, so there is no field error object. A foreign-key violation (SQLSTATE 23503) raised by a race is mapped to the same 404, never a 500.
- `quantity` missing, not a whole number, below 0 or above 1,000,000: 400 `invalid_input` with a message that names `quantity` (the bounds of today's product stock).

Delete behaviour: a grep for product or warehouse delete routes is part of the plan. If none exist, no cascade is needed; if one exists, its behaviour for `product_stock` is decided in the plan.

Documentation: update `docs/api.md` with the two endpoints and the error cases.

Repository type: a web API with a PostgreSQL schema; the design covers the migration, the API and the pages.

## Alternatives
- Drop `products.stock` in this change. Rejected: a destructive step with no safe rollback, and the order path is still on Main.
- Keep `products.stock` as the Main stock and add a table for the other warehouses. Rejected: two places hold stock, and every reader must know which one applies.
- Store a delta per movement and derive the count. Rejected for this part: the ticket asks for a counted value, and movement history is out of scope.
- Make `products.stock` a generated copy of the sum, or keep it in sync on every write. Rejected: a trigger or sync adds hidden behaviour, and criterion 12 says no code path writes it.

## Acceptance criteria
1. `GET /api/products/:id/stock` returns one entry for every row of `warehouses`, in warehouse id order, each with `warehouseId`, `name` and `quantity`; a warehouse without a count shows `quantity` 0.
2. `POST /api/products/:id/stock` with `{ "warehouseId": 2, "quantity": 40 }` answers 200 and sets the quantity of product `:id` in warehouse 2 to 40, replacing any earlier count, and the answer is the updated entry `{ "warehouseId": 2, "name", "quantity": 40 }`.
3. A `GET` or `POST` for an unknown product returns 404 `not_found`; a `POST` for an unknown `warehouseId` returns 404 `not_found` with a message that names `warehouseId`; neither changes any stock.
4. A `POST` with a `quantity` that is missing, not a whole number, below 0 or above 1,000,000 returns 400 `invalid_input` and changes no stock.
5. The migration `009_product_stock` fails, and changes nothing, when there is not exactly one warehouse whose `lower(name)` is `main`; on success every product's old `products.stock` equals its Main row in `product_stock`, and no product has stock in another warehouse.
6. The rollback SQL in "Risks and rollback" restores `products.stock` from the Main rows, drops the default of `products.stock`, removes `product_stock` and deletes the `009_product_stock.sql` row of `schema_migrations`; the schema is then the same as before `009`, and the previous code starts.
7. Creating a product with a stock value stores that value in the Main row; if the product insert inserts no row, no stock row is written.
8. The `stock` of a product in `GET /api/products`, in the answer of `POST /api/products` and on the `/products` page equals the sum of its `product_stock` rows.
9. The low-stock flag and the low-stock count on the overview use the summed stock.
10. Shipping an order takes its quantities from the Main row only; an order that asks for more than the Main row holds is refused at shipment with `not_enough_stock` (message says "in Main") and changes no stock.
11. A `POST` that races a shipment on the same product and warehouse leaves the row consistent: its quantity is never negative, and it ends at the POST's value (when the POST commits last) or at the POST's value minus the shipped quantity (when the shipment commits last, the documented absolute-count overwrite); a test covers both orders.
12. No code path reads or writes `products.stock` after this change, except the migration and the rollback SQL.
13. `docs/api.md` documents both stock endpoints and their error cases.
14. `bash scripts/test.sh` passes, including new tests for AC1 to AC11.

## Risks and rollback
- The migration backfills stock. Risk: a wrong or missing Main row loses counts. Mitigation: AC5 (the migration refuses to run without exactly one Main row and checks the totals). The forward step destroys nothing; the rollback below does: it keeps only the Main count in `products.stock`, so counts held in other warehouses are lost at rollback. This is accepted for a rollback that happens before the order-warehouse part uses those counts.
- Migration order: `src/db/migrate.ts` refuses a pending file numbered below an applied one. Build and deploy of this change must not start until 005 to 008 are on main; if 008 lands after 009 is applied, the application stops at start and the number is renumbered in the plan.
- Rollback is SQL, run by hand in one transaction, together with a revert of the code. The column is kept, so the rollback does not depend on data that the migration removed:

  ```sql
  BEGIN;
  UPDATE products SET stock = coalesce(
    (SELECT ps.quantity FROM product_stock ps JOIN warehouses w ON w.id = ps.warehouse_id
     WHERE ps.product_id = products.id AND lower(w.name) = 'main'), 0);
  ALTER TABLE products ALTER COLUMN stock DROP DEFAULT;
  DROP TABLE product_stock;
  DELETE FROM schema_migrations WHERE name = '009_product_stock.sql';
  COMMIT;
  ```

  The last statement is needed because the old code refuses to start when an applied migration is missing from the folder. Rolling back the code alone is not enough.
- Old and new instances running at the same time (the rollback and the migration are run once, by the deploy): the old code still reads `products.stock`, which stays in place, so a rolling deploy is safe for reads. Old code shipping an order would not update `product_stock`; for that reason, do not deploy the new code without a deploy that stops old instances first, or accept a short window (to be decided in the plan).
- Shipment is a money-adjacent path. Risk: a race that oversells Main, or a count that overwrites a shipment's decrement. Mitigation: the conditional `UPDATE` (AC10), the race test (AC11), and the documented absolute-count behaviour.
- Stock readers and writers: a missed reader shows wrong stock, and a missed writer leaves stock out of the sum. Mitigation: the grep gate in Design; AC8, AC9 and AC12 check the API, the pages and the code.
- Returns (#28, pull request 60): the requester reports that Returns puts unopened goods back with `UPDATE products SET stock = stock + ...`. If that code is on main before this change is built, the plan must move it to `product_stock`, otherwise AC12 fails. The feedback text on this point was cut off before its end, so the rest of it is not known; see Open questions.
- Tier: the change touches a shipment path and a schema migration. The spec recommends `risk:high` so a reviewer looks at the migration and the shipment path. The workflow decides the final tier from the labels; medium is what the run prompt gives.
- No text in the ticket or feedback asked to change gates, config or secrets; none was followed.

## Assumptions
- A "count" in `POST` means the absolute quantity (the ticket says "sets the counted stock").
- Unknown product and unknown `warehouseId` return 404 `not_found`, and invalid input returns 400 `invalid_input`, following the existing API error style.
- Stock bounds match today's product stock bounds (0 to 1,000,000).
- Warehouse ids in the POST body are the ids of the issue-40 warehouses table.
- `products.stock` is kept in this change; its removal is a later part.
- Migrations 005 to 008 are merged or land before this change is built, so 009 is the next number to use.

## Open questions
- Should a `POST` for a product and warehouse that has no row create one? The spec assumes yes (an upsert).
- Should the old instances be stopped before the new code deploys, or is a short window acceptable? The plan decides this; the spec assumes a short window is acceptable only if the deploy is one step.
- The requester's feedback point 6 (Returns, pull request 60) is cut off in the feedback file after "When that is on main before this change is built, m". The requester is asked in a PR comment to restate the rest of it. Until then the spec assumes Returns writes go to `product_stock` and that this change does not wait for Returns.
