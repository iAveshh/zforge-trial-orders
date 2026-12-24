# Warehouses: transfer stock in one step (issue-43, #43)

## Plan

Implements the approved spec `zforge-evidence/issue-43/spec.md`: `POST /api/transfers` moves stock of one product from one warehouse to another in one transaction. Tier: medium. Four tasks, each committed only when the test command passes. Every task starts with the failing test.

Commands used (from `zforge.yaml`):
- test: `bash scripts/test.sh` (type check, then the full test suite)
- build: `npm run build`
- install: `bash scripts/install.sh` (only if dependencies are missing)

The tests read the database address from the environment variables `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL`; no task sets or hard-codes them.

## Acceptance criteria map

| Criterion | Task |
| --- | --- |
| 1, 2 (201 answer, counts moved and reported) | Task 2 |
| 3 (409 `not_enough_stock`, nothing changes) | Task 2 |
| 4 (same warehouse is 400) | Task 1 |
| 5 (quantity and field validation, 400) | Task 1 |
| 6 (destination cap 1,000,000, 400) | Task 2 |
| 7 (unknown product or warehouse, 404) | Task 2 |
| 8 (no row in source counts as 0, 409) | Task 2 |
| 9 (opposite transfers do not deadlock; shipment race) | Task 3 |
| 10 (docs and error table) | Task 4 |
| 11 (existing tests pass, no `products.stock` use) | Task 4 (final run) and Task 5 |

## Task 1: Input of a transfer, with validation

Files:
- Create `src/transfers/input.ts`
- Create `test/transfers.test.ts`

Steps:
1. Write `test/transfers.test.ts` with a `describe('transfers input')` block that calls `readTransfer` directly (no HTTP, no database). Cases, each expecting an `AppError` with code `invalid_input`:
   - missing `productId`, `fromWarehouseId`, `toWarehouseId` or `quantity`;
   - a string where a number is expected (`"1"`);
   - `quantity` of 0, of -1, of 1.5, and of 1,000,001;
   - `fromWarehouseId` equal to `toWarehouseId`;
   - `productId` of 0 and of 2147483648.
   The module does not exist yet, so the file fails to import: that is the expected failing result.
2. Run `bash scripts/test.sh`. Expected: before step 3, the new file fails; after step 3 it passes; all other tests pass.
3. Create `src/transfers/input.ts` exporting `readTransfer(fields: Fields)`. It returns `{ productId, fromWarehouseId, toWarehouseId, quantity }` using `readWhole` from `src/http/input.ts`:
   - `productId`, `fromWarehouseId`, `toWarehouseId`: `{ min: 1, max: MAX_ID }`;
   - `quantity`: `{ min: 1, max: 1_000_000 }`;
   - when `fromWarehouseId === toWarehouseId`, throw `invalid(...)` from `src/http/errors.ts` with the message `From and to must be different warehouses`.
4. Add one case to `test/transfers.test.ts`: valid input returns the four fields unchanged. Run `bash scripts/test.sh`. Expected: all tests pass.
5. Commit: `Transfers: input validation (issue-43)`.

## Task 2: The transfer, its route and its answers

Files:
- Create `src/transfers/store.ts`
- Create `src/transfers/routes.ts`
- Modify `src/app.ts` (import and register `transferRoutes` after `warehouseRoutes`)
- Modify `test/transfers.test.ts`

Steps:
1. Extend `test/transfers.test.ts` with a `describe('transfers API')` block using `startApp` from `test/helpers/app.ts`, and add the HTTP cases from the spec's list that Task 1 left out (status 400 `invalid_input` and unchanged `product_stock` for bad fields, zero quantity, same warehouse; 400 for `productId` 0):
   - success: product 1 in warehouse 1 has 30 and in warehouse 2 has 5; move 10; expect 201 and `{ productId, fromWarehouseId, toWarehouseId, quantity: 10, from: { warehouseId: 1, quantity: 20 }, to: { warehouseId: 2, quantity: 15 } }`;
   - source with no row counts 0: a move of 1 answers 409 `not_enough_stock`;
   - insufficient stock (move 31 from 30) answers 409 `not_enough_stock`, message names the product code, the source warehouse and the quantity left, and no quantity changes;
   - destination cap: destination at 999,995 and move 10 answers 400 `invalid_input` with the message `Destination warehouse would hold more than 1000000 pieces`, no change;
   - order of checks: source short (move 31 from 30) and destination at 999,995 together answers 409 `not_enough_stock`, not 400, because the source check comes first;
   - unknown product answers 404 `not_found`; unknown `fromWarehouseId` answers 404 `not_found`; unknown `toWarehouseId` answers 404 `not_found` (three separate tests), no change;
   - the total over all warehouses is unchanged after a successful move.
   Create the rows with `app.db.pool.query` where needed.
2. Run `bash scripts/test.sh`. Expected: these fail (`not_found` for the route).
3. Create `src/transfers/store.ts` exporting `transferStock(pool, input)` that calls `inTransaction` from `src/db/pool.ts` and does, in order:
   1. `INSERT INTO product_stock (product_id, warehouse_id, quantity) VALUES ($1, $2, 0), ($1, $3, 0) ON CONFLICT (product_id, warehouse_id) DO NOTHING`, with the two warehouse ids sorted ascending, so both rows exist and the lower id is inserted first;
   2. `SELECT warehouse_id, quantity FROM product_stock WHERE product_id = $1 AND warehouse_id IN ($2, $3) ORDER BY warehouse_id FOR UPDATE`;
   3. if the source quantity is below `quantity`: throw `conflict('not_enough_stock', \`Not enough stock of ${code} in ${sourceName}: ${left} left, ${quantity} needed\`)`, where `code` is the product code and `sourceName` the source warehouse name, both read in the same transaction (for example `Not enough stock of CAB-1 in Main: 30 left, 31 needed`);
   4. if the destination quantity plus `quantity` exceeds 1,000,000: throw `invalid('Destination warehouse would hold more than 1000000 pieces')`;
   5. `UPDATE product_stock SET quantity = quantity - $3 WHERE product_id = $1 AND warehouse_id = $2` for the source and `quantity + $3` for the destination; then read both counts after the move and return them.
   Catch foreign-key violations (`code` `23503`) raised by step 1: constraint `product_stock_product_id_fkey` maps to `notFound('Product')`; `product_stock_warehouse_id_fkey` maps to `AppError(404, 'not_found', 'fromWarehouseId or toWarehouseId names no warehouse')`, mirroring `setStock` in `src/products/store.ts`. Re-throw anything else.
4. Create `src/transfers/routes.ts` exporting `transferRoutes` with one `POST /api/transfers` route: `readTransfer(fields)`, then `transferStock`, answered with `status: 201`.
5. Register `transferRoutes` in `src/app.ts` next to `warehouseRoutes`.
6. Run `bash scripts/test.sh`. Expected: all Task 1 and Task 2 cases pass; no other test changes result.
7. Commit: `Transfers: move stock between warehouses (issue-43)`.

## Task 3: Concurrency and the shipment race

Files:
- Modify `test/transfers.test.ts`

Steps:
1. Add a `describe('transfers concurrency')` block:
   - opposite transfers of one product at the same time, rows exist: A to B and B to A, both with quantity 5, where each of the two warehouses (A and B, neither of them `Main` is required) holds at least 5 pieces of the product beforehand, so that both transfers can answer 201. Expect both answer 201 and finish within the test timeout (no deadlock); the total over all warehouses is unchanged; no count is negative;
   - opposite transfers of one product at the same time, rows do not exist yet: use two warehouses other than `Main` (a new product always gets a row in `Main`, so `Main` must not be one of them), and a product with no `product_stock` rows at all. Both warehouses hold 0, so AC8 applies: expect both transfers to answer 409 `not_enough_stock`, both finish within the test timeout (no deadlock), and the total over all warehouses is 0 before and after;
   - a multi-line shipment from `Main` (`POST /api/orders/:id/ship`, an order with two products, one of them the transferred product) racing a transfer of that product from `Main` to another warehouse, where `Main` holds enough for only one of the two. A successful shipment answers 200 (as in `test/orders.test.ts`), a refused one 409 `not_enough_stock`; a successful transfer answers 201. Accept only the two consistent outcomes: shipment 200 with transfer 409, or shipment 409 with transfer 201. For each outcome check the matching total: if the shipment succeeded, the total of the product over all warehouses drops by the shipped quantity and the transfer changed nothing; if the transfer succeeded, the total over all warehouses is unchanged by the transfer and the shipment changed nothing. In both cases no count is negative. The later request re-checks its quantity after the lock is taken.
2. These are characterization tests: they describe behaviour that Task 2 already provides, so they pass on the Task 2 code. To confirm they can fail, make two temporary mutations in `src/transfers/store.ts`, one at a time:
   - Lock order: split step 2 into two statements, `SELECT quantity FROM product_stock WHERE product_id = $1 AND warehouse_id = $2 FOR UPDATE` for the source (`$2` is the source id), then the same for the destination, so the source row is locked first and then the destination row. The two opposite transfers of the concurrency test then lock in opposite order.
   - Insert order (no-rows case): replace the ascending insert of step 1 with a descending one (the higher warehouse id inserted first, in the same single statement).
   For each mutation, run the opposite pair of the concurrency test in 20 fixed rounds (each round runs A to B and B to A at the same time on freshly reset rows with the same counts). Postgres ends a deadlock itself, so the lock-order mutation must produce at least one round with a 500 (deadlock detected) rather than a hang. If a mutation produces zero failing rounds, the check is inconclusive: repeat it with 100 rounds before reporting. Report, for each mutation, the number of failing rounds and the response. Then restore the Task 2 order (ascending warehouse id for both the insert and the lock) and run `bash scripts/test.sh` again. Expected final result: all tests pass. A failure with the correct order means the Task 2 store must be fixed before continuing.
3. Commit: `Transfers: concurrency tests (issue-43)`.

## Task 4: Documentation and the no-stock guard

Files:
- Modify `docs/api.md`

Steps:
1. Add a `## Transfers` section after `## Warehouses` (line 93 of `docs/api.md`), before `## Orders`. Its text:
   - the request: `POST /api/transfers` with the JSON body `{ "productId", "fromWarehouseId", "toWarehouseId", "quantity" }`; `quantity` is a whole number from 1 to 1,000,000; `fromWarehouseId` and `toWarehouseId` must differ;
   - the 201 answer: `{ "productId", "fromWarehouseId", "toWarehouseId", "quantity", "from": { "warehouseId", "quantity" }, "to": { "warehouseId", "quantity" } }`, where the two quantities are the counts after the move, read in the same transaction;
   - failures: 409 `not_enough_stock` when the source holds fewer pieces (a warehouse with no count counts 0); 400 `invalid_input` for a bad field, equal warehouses, or a destination that would pass 1,000,000; 404 `not_found` for an unknown product or warehouse;
   - the rule that nothing changes on any failure.
2. Add `POST /api/transfers` to the `invalid_input`, `not_found` and `not_enough_stock` rows of the `## Errors` table, in the same style as the existing rows.
3. Run `bash scripts/test.sh`. Expected: all tests pass, including `test/no-product-stock-writers.test.ts` (no code names `products.stock`).
4. Commit: `Transfers: API docs (issue-43)`.

## Task 5: Build and final check

Steps:
1. Run `npm run build`. Expected: passes.
2. Run `bash scripts/test.sh`. Expected: type check and full suite pass.
3. Check that `git status` shows no file under `zforge-work/` as staged or added to the branch.

## Risks handled in the plan

- Deadlock: both rows are inserted and locked in ascending warehouse id order (Task 2 step 3, tested in Task 3).
- Negative stock: conditional check before the update, plus the database `quantity >= 0` check.
- Shipment race: covered by the shipment test in Task 3.
- No migration: the plan adds no schema change; rollback is removing the route, module and docs section.

## Out of scope (from the spec)

No in-transit state, no transfer history, no change to shipments, counts or `products.stock`, no user interface.
