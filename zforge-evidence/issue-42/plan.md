# Plan: Warehouses: choice at order time (issue-42, PR #69)

Tier: medium. Spec: `zforge-evidence/issue-42/spec.md`. Commands: tests `bash scripts/test.sh`, build `npm run build`, install `bash scripts/install.sh` (only if dependencies are missing). The tests read the `ZFORGE_DB_*` variables from the environment; no values are written here.

## Precondition (blocks Task 1)

The spec numbers the migration 012 because 010 and 011 belong to the open changes #65 and #66. Before Task 1, run `ls db/migrations`: this branch has 001 to 009 only. If 010 and 011 are still absent, the build stops and a PR comment asks for #65 and #66 to merge first. Do not create 010 or 011 in this change.

## Facts from the code (checked while planning)

- `src/orders/store.ts`: `SUMMARY` is the one query behind `listOrders`, `listOrdersOfCustomer`, `listOrderExport` and `getOrder`. Adding the warehouse columns there covers every order answer (criterion 7). The CSV builds its own fields and does not change.
- `placeOrder` runs `checkMove`, then `no_lines`, then the status update. The warehouse check goes between the `no_lines` check and the status update. `checkMove` returns `void`, so `shipOrder` reads `warehouse_id` from the order row it has already locked (`SELECT warehouse_id FROM orders WHERE id = $1`), before the stock loop.
- `shipOrder` hard-codes `lower(name) = 'main'` in the `UPDATE` (line 210) and in the `not_enough_stock` lookup (lines 216-217).
- `src/returns/store.ts` lines 108-112 hard-code `Main` for the return insert.
- `src/orders/pages.ts` `orderPage` has the definition list (`<dl>`) at the top; the warehouse goes there.
- `test/no-product-stock-writers.test.ts` allows only migrations 001 and 009 to name `products.stock`; the new migration and code must not name it.
- `test/product-stock-migration.test.ts` copies migrations by number into a folder (`copyUpTo`); the new migration test follows that pattern.
- `test/helpers/fixtures.ts` has only product and customer constants; `mainStockOf` is the one warehouse helper and it only reads.

## Tasks

Each task: write the failing test, run it and see it fail, implement, run the tests and see them pass, then commit. Tasks 1 to 5 must ship as one change: after Task 3 alone, orders placed from `North` still ship and return from `Main`. Every commit stays green, but do not merge the PR before Task 5 is in.

### Task 1: Migration 012 adds `orders.warehouse_id` and backfills `Main` (criterion 11)

- Test (first): `test/order-warehouse-migration.test.ts`, modelled on `test/product-stock-migration.test.ts`. Copy migrations up to 011 and migrate. Insert one placed order (`placed_at` set) and one draft order. Copy 012 and migrate. Expect the placed order's `warehouse_id` to equal the id of `Main`, and the draft's to be NULL. Second test: rename `Main` away before migration 012 runs; the migration refuses (error names `012_order_warehouse.sql`) and creates no column. Run: `bash scripts/test.sh`. Expected: fails (no column).
- Implement: `db/migrations/012_order_warehouse.sql`. Same style as 009: a `DO $$` check that exactly one warehouse is named `Main` (raise otherwise); `ALTER TABLE orders ADD COLUMN warehouse_id integer REFERENCES warehouses(id);`; `UPDATE orders SET warehouse_id = (SELECT id FROM warehouses WHERE lower(name) = 'main') WHERE placed_at IS NOT NULL;`. Drafts and orders cancelled before placing stay NULL.
- Expected after change: `bash scripts/test.sh` passes.
- Commit: `Orders: warehouse_id, backfilled to Main for placed orders (issue-42)`.

### Task 2: Order answers show `warehouseId` and `warehouseName` (criterion 7)

- Test (first): in `test/orders.test.ts`, a draft order's answer has `warehouseId: null` and `warehouseName: null`; an order cancelled before placing does too; a placed order from the backfill shows `Main`. Check the list endpoint answer as well. Expect fail.
- Implement: `src/orders/store.ts` — add `warehouseId: number | null` and `warehouseName: string | null` to `OrderSummary`; add to `SUMMARY`: `o.warehouse_id AS "warehouseId", w.name AS "warehouseName"` with `LEFT JOIN warehouses w ON w.id = o.warehouse_id`.
- Commit: `Orders: show the warehouse of each order (issue-42)`.

### Task 3: Test fixtures can stock a warehouse other than Main

- Add a helper to `test/helpers/fixtures.ts` (or `test/helpers/orders.ts`): `stockIn(pool, productId, warehouseName, quantity)` that upserts the `product_stock` row for the named warehouse, and a `warehouseIdNamed(pool, name)` lookup. Add a small test in `test/fixtures.test.ts` or inside the first test file that uses them, so the helper is itself checked. No expectation in existing tests changes; `bash scripts/test.sh` stays green.
- Commit: `Tests: fixtures can stock a warehouse other than Main (issue-42)`.

### Task 4: Placement chooses the warehouse (criteria 1, 2, 3, 10)

- Tests (first), in new `test/order-warehouse.test.ts` using the Task 3 helpers and `test/helpers/orders.ts`:
  - first warehouse by name, letter case ignored, that holds everything (e.g. a warehouse `north` before `Zeta`, Main short of stock);
  - no warehouse holds everything: the first by name, order `placed`, no `product_stock` row changes;
  - a product with no stock row counts 0;
  - duplicate lines of one product add up (two lines of 3 and 4 need 7; a warehouse with 6 is not chosen);
  - no warehouse at all: `conflict` with code `no_warehouse`, status stays `draft`, no stock changes;
  - `no_lines` still wins over `no_warehouse` when there are no lines.
  Expect fail.
- Implement in `placeOrder`: after the `no_lines` check, read the warehouses `ORDER BY lower(name), id` with the summed needed quantity per product (`order_lines` `GROUP BY product_id`); a candidate holds it when for every product `coalesce(stock, 0) >= needed`; choose the first holding candidate, else the first candidate; if there is none, throw `conflict('no_warehouse', 'There is no warehouse to ship from')`. Then `UPDATE orders SET status = 'placed', placed_at = $2, delivery_date = $3, warehouse_id = $4`. The placed e-mail stays as it is.
- Commit: `Orders: choose the warehouse when an order is placed (issue-42)`.

### Task 5: Shipping takes from the order's warehouse (criteria 4, 5)

- Tests (first), in `test/order-warehouse.test.ts`:
  - an order placed from `North` ships and takes stock from `North` only; `Main` unchanged;
  - a refused shipment (short in `North`) answers `not_enough_stock` 409; the message reads `Not enough stock of <code> in North: <n> left, <m> needed`; the order stays `placed`; no stock changes;
  - concurrency: two orders placed from `North` for the same product are shipped in parallel (`Promise.all`); both answer 200; `North` drops by the sum of both quantities; `Main` is unchanged.
  Expect fail.
- Implement in `shipOrder`: read `warehouse_id` of the locked order; replace the `Main` subquery in the `UPDATE` with `warehouse_id = $3`; in the error lookup use `warehouse_id = $3` and put the warehouse name in the message. Keep the product-order `GROUP BY`.
- Commit: `Orders: ship from the warehouse of the order (issue-42)`.

### Task 6: Unopened returns go back to the order's warehouse (criterion 6)

- Test (first): in `test/returns-api.test.ts`, an order from `North` with an unopened return adds to `North` and not `Main`. Expect fail.
- Implement in `src/returns/store.ts`: the insert selects the order's warehouse: `INSERT INTO product_stock (product_id, warehouse_id, quantity) SELECT $1::integer, o.warehouse_id, $2::integer FROM orders o WHERE o.id = $3 ON CONFLICT (product_id, warehouse_id) DO UPDATE SET quantity = product_stock.quantity + EXCLUDED.quantity`, passing `orderId`.
- Commit: `Returns: unopened pieces go back to the warehouse of the order (issue-42)`.

### Task 7: Order page, API docs, and criterion 9 (criteria 8, 9, 12)

- Test (first): new `test/order-page-warehouse.test.ts`. A placed order's page shows its warehouse name; a draft's page shows that no warehouse is chosen; neither page has a warehouse `<select>` or input. Criterion 9 test, in the same file or `test/orders.test.ts`: a line request carrying a `warehouseId` field is ignored (the line takes no warehouse, the answer's lines have no warehouse key). Expect fail.
- Implement: `src/orders/pages.ts` — in `orderPage` `<dl>`, add `<dt>Warehouse</dt><dd>${order.warehouseName ?? 'No warehouse chosen until the order is placed'}</dd>`, shown for every order. No selector; the line table and add-line form unchanged.
- Docs: `docs/api.md` — add `warehouseId` and `warehouseName` to order answers; the `place` call chooses the warehouse and can answer 409 `no_warehouse` (new row in the error table); the Stock section says shipments take stock from the order's warehouse; the `not_enough_stock` row says it is the order's warehouse and the message names it; the Returns text says unopened pieces go back to the order's warehouse; the add-line call is unchanged.
- Commit: `Orders: warehouse on the order page and in docs/api.md (issue-42)`.

### Task 8: Full check (criteria 1 to 12)

- Run `bash scripts/test.sh` and `npm run build`. Both must pass. `test/no-product-stock-writers.test.ts` must still pass (the new code must not name `products.stock`).
- Pass condition for the grep: `lower(name) = 'main'` must not appear in `src/orders/store.ts` or `src/returns/store.ts` after Tasks 5 and 6. The only `'main'` lookup left in the change is the backfill in migration 012.
- No commit unless a fix is needed; a fix is committed as `Orders: fix found by the full check (issue-42)`.

## Acceptance criteria map

| Criterion | Task |
|---|---|
| 1 choice rule | 4 |
| 2 summed quantities, missing row = 0 | 4 |
| 3 placing reserves nothing, no new status | 4 |
| 4 shipment from the order's warehouse | 5 |
| 5 `not_enough_stock` names product and warehouse | 5 |
| 6 returns go to the order's warehouse | 6 |
| 7 `warehouseId` and `warehouseName` in every answer | 2 |
| 8 order page | 7 |
| 9 add-line unchanged | 7 (test and docs) |
| 10 `no_warehouse` refusal | 4 |
| 11 migration 012 backfill | 1 |
| 12 `docs/api.md` | 7 |

## Risks for the build

- Precondition above: no build without 010 and 011 on the branch.
- The concurrency test in Task 5 uses two shipments only; keep it deterministic by asserting the final stock, not the timing.
- Tasks 1 to 6 ship together (see the note at the top of Tasks).
