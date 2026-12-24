# Review: issue-42 (warehouse of each order)

Reviewed in the verify stage by reading `git diff origin/main...HEAD` (source, migration, docs, tests) against `zforge-evidence/issue-42/spec.md`. No `/code-review` or `/simplify` run. No code was changed in this stage, so there are no fixes to commit.

## Spec compliance

- AC1 and AC2: `chooseWarehouse` in `src/orders/store.ts` orders candidates by `holds DESC, lower(name), id`, sums the lines of each product, and treats a missing stock row as 0 (`LEFT JOIN` with `coalesce`). Tests: `test/order-warehouse.test.ts`.
- AC3: placement only updates `orders`; no `product_stock` write. Test: "picks the first warehouse by name when none holds the whole order, and reserves nothing".
- AC4: `shipOrder` reads `warehouse_id` from the order row locked by `checkMove`, and takes each product from that warehouse in product order. Test: "ships an order placed from East from East only, and leaves Main as it was".
- AC5: shortage gives `not_enough_stock` with the code, warehouse name, stock left and amount needed; the transaction rolls back. Tests: `test/order-warehouse.test.ts` and `test/product-stock.test.ts`.
- AC6: `recordReturn` inserts into `product_stock` using `orders.warehouse_id`. Test: `test/returns-api.test.ts`.
- AC7: `SUMMARY` selects `warehouseId` and `warehouseName` (LEFT JOIN), so single-order and list answers both carry them. Test: `test/orders.test.ts`.
- AC8: `src/orders/pages.ts` shows the warehouse name, a draft text, and a cancelled-before-placing text; no selector. Tests: `test/order-page-warehouse.test.ts`.
- AC9: the add-line path is unchanged; the line takes no warehouse. Test: `test/orders.test.ts`.
- AC10: `no_warehouse` (409) is thrown inside the placement transaction, after the `no_lines` check; nothing changes. Test: `test/order-warehouse.test.ts`.
- AC11: `db/migrations/012_order_warehouse.sql` refuses unless exactly one warehouse is named `Main`, adds the nullable column, and backfills only `placed_at IS NOT NULL`. Test: `test/order-warehouse-migration.test.ts`.
- AC12: `docs/api.md` states the placement, shipment, refusal and return rules and the `no_warehouse` row (read by hand).

## Correctness

- `shipOrder` relies on `warehouse_id` being non-null for every placed order. The migration backfills all placed orders and placement always sets it, so this holds.
- `recordReturn` inserts `o.warehouse_id`. A shipped order always has a warehouse, so no NULL warehouse is written.
- Placement reads stock without a lock, as the spec's Risks section states; shipment checks again and refuses.
- Placement checks `no_lines` before `no_warehouse`, as the spec's Design section orders them.

## Edge cases and error paths

- No warehouse at all: `no_warehouse`, nothing saved.
- Shortage at shipment: `not_enough_stock`, order stays `placed`, nothing changed.
- Duplicate lines of one product are summed before the comparison.
- Two concurrent shipments with opposite line order: covered by a test; both succeed in this run.

## Dead code and unrelated changes

None found. The change touches only the order, return, page, docs and test files named in the spec, plus the `zforge-evidence/issue-42/` files the workflow writes.

## Findings

1. `src/orders/pages.ts` (cancelled order never placed says it waits for placing; AI review finding l-1). Resolved: the page now shows "None: the order was cancelled before it was placed" for such an order (commit a19cf97). Verified by reading the current code and the test "says the order was cancelled before placing, not that it waits for placing". The AI review JSON still lists it as open because it was written before that commit.
2. Open decision for the human approver (AI review d-1): the ticket (`zforge-work/ticket.md`) asks for a warehouse on each order line, with mixed orders and per-line shipping. The approved spec chooses one warehouse per order, chosen at placement, as the requester's answer. The code follows the spec. Not a code defect; the approver should confirm the spec replaces the ticket's per-line criteria 1 to 4.
3. Open decision for the human approver (AI review d-2): the spec's Open questions section says "None", and the requester's closing text covers the questions of the first draft. The approver should confirm no question remains open.

Open after this review: items 2 and 3 are decisions, not defects in the change. No defect found in the code.
