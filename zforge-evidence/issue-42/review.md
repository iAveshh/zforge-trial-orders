# Review: issue-42 (warehouse of each order)

Reviewed by reading `git diff origin/main...HEAD` (source, migration, docs, tests) against `zforge-evidence/issue-42/spec.md`. No `/code-review` run.

## Spec compliance

Every acceptance criterion has a test or a manual check; the mapping is in `pr.md`. AC12 (docs) was checked by reading the `docs/api.md` diff, which states the rules in criteria 1, 4, 5, 6 and 7 and the `no_warehouse` row.

## Correctness

- `chooseWarehouse` (`src/orders/store.ts`): candidates are ordered by `holds DESC, lower(name), id`, so the first warehouse holding everything wins, else the first by name. `coalesce` covers warehouses with no stock row. Lines are summed per product before the comparison. Orders with no lines are refused before the choice runs.
- `shipOrder`: the warehouse is read from the order row locked by `checkMove`; the conditional update and the message lookup both use that warehouse; product order is unchanged.
- `recordReturn`: the insert takes `orders.warehouse_id` for the order of the return. A shipped order always has a warehouse after migration 012, so the insert cannot write a NULL warehouse.
- Migration 012: refuses to run unless exactly one warehouse is named `Main`, adds the nullable column, then backfills placed orders only.
- Placement reads stock without a lock, as the spec's Risks section states; shipment re-checks and refuses.

## Edge cases and error paths

- No warehouse at all: `no_warehouse` (409), nothing saved (test in `order-warehouse.test.ts`).
- Shortage at shipment: `not_enough_stock` names product, warehouse, stock left and needed; the order stays `placed` (test in `order-warehouse.test.ts`).
- Placement of an order without lines still answers `no_lines` (test in `order-warehouse.test.ts`).

## Dead code and unrelated changes

None found. The diff touches only the order, return, page, docs and test files named in the spec, plus the `zforge-evidence/issue-42/` evidence files written by the workflow.

## Findings

No defects found. No code was changed in this stage, so there are no fixes to commit.

Open: none.
