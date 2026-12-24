# Warehouses: transfer stock in one step (issue-43, #43)

## Problem

A van moves goods from one warehouse to another each week. The application has no way to record that move, so the stock counts in the two warehouses stay wrong until someone counts again by hand. The ticket asks for a single call that moves stock from one warehouse to another for one product.

## Goals

- Add `POST /api/transfers`, which takes `{ "productId", "fromWarehouseId", "toWarehouseId", "quantity" }` and moves that many pieces of the product from the source warehouse to the destination warehouse in one database transaction.
- On success, answer 201 with the moved amount and the resulting quantity of the product in both warehouses.
- Refuse the move, with nothing changed, when the source warehouse holds fewer pieces than requested (409 `not_enough_stock`).
- Refuse a move whose source and destination are the same warehouse.
- Document the call in `docs/api.md`, including its error codes.

## Non-goals

- Transfers that are on the way for days (in transit state, arrival, cancellation). The ticket puts them out of scope; this change moves the stock at once.
- A transfer history table or a list endpoint for transfers. No record of past transfers is kept in this change.
- Changing how shipments (`POST /api/orders/:id/ship`) choose their warehouse. Shipments still take stock from `Main` only.
- Changes to product stock counts (`POST /api/products/:id/stock`) or to the `products.stock` column, which stays unused as set by issue-41.
- A user interface for transfers.

## Design

Endpoint and module:

- A new route `POST /api/transfers` in a new module `src/transfers/` (routes and store), registered next to the warehouse routes in `src/app.ts`, following the layout of `src/warehouses/`.
- Input is read with the same whole-number helper that `readStockCount` uses in `src/products/store.ts`:
  - `productId`: whole number, 1 to `MAX_ID`.
  - `fromWarehouseId` and `toWarehouseId`: whole numbers, 1 to `MAX_ID`.
  - `quantity`: whole number, 1 to 1,000,000.
  - A missing or wrongly typed field, or a `fromWarehouseId` equal to `toWarehouseId`, answers 400 `invalid_input`.

Transaction (one `inTransaction` call, the same helper as `shipOrder` in `src/orders/store.ts`):

1. Make sure both rows exist. Insert the missing rows with quantity 0 in one statement, `INSERT INTO product_stock (product_id, warehouse_id, quantity) VALUES ($1, $2, 0), ($1, $3, 0) ON CONFLICT (product_id, warehouse_id) DO NOTHING`, with the two warehouse ids sorted ascending (the lower id first). Inserting in id order means two opposite transfers of a product with no rows yet cannot wait for each other's uncommitted insert.
2. Lock both rows with `SELECT ... WHERE product_id = $1 AND warehouse_id IN ($2, $3) ORDER BY warehouse_id FOR UPDATE`, again lowest warehouse id first.
3. If the source quantity is below the requested quantity, roll back and answer 409 `not_enough_stock` with a message naming the product code, the source warehouse and the quantity left, in the style of the shipment message.
4. If the destination quantity after the move would be above 1,000,000 (the same cap a stock count has), roll back and answer 400 `invalid_input` with a message that names the destination count limit. Nothing changes.
5. Otherwise subtract the quantity from the source row and add it to the destination row, and commit.

Unknown ids:

- An unknown product, or a `fromWarehouseId` or `toWarehouseId` that names no warehouse, answers 404 `not_found`. The foreign keys on `product_stock.product_id` and `product_stock.warehouse_id` make the insert in step 1 fail; the failure is mapped to 404 in the same way `setStock` maps `product_stock_warehouse_id_fkey` (`src/products/store.ts`). Tests cover an unknown product and an unknown warehouse separately.

Answer (201):

```json
{
  "productId": 1,
  "fromWarehouseId": 1,
  "toWarehouseId": 2,
  "quantity": 10,
  "from": { "warehouseId": 1, "quantity": 30 },
  "to": { "warehouseId": 2, "quantity": 15 }
}
```

The `from` and `to` quantities are the counts after the move, read in the same transaction.

Database: no migration. The existing `product_stock` table already has the `quantity >= 0` check, which is a second guard against a negative count.

Test plan (for the build stage): tests in `test/transfers.test.ts` covering the success path and the resulting counts, the 409 with no change, the same-warehouse 400, the destination cap 400, unknown product and unknown warehouse 404, a missing or bad field 400, and a concurrency test that runs opposite transfers of the same product at the same time, both when the rows already exist and when neither row exists yet, and checks that the total stock is unchanged and no count goes negative.

Docs: add a `## Transfers` section to `docs/api.md` with the body, the answer, and the rule that nothing changes on failure; add `POST /api/transfers` to the `invalid_input`, `not_found` and `not_enough_stock` rows of the error table.

Repository type: this is a TypeScript service with a PostgreSQL database and a sandbox deploy script; the design above uses the existing database and HTTP layers.

## Alternatives

- Two calls (a shipment-like decrement and a count increment). Rejected: a failure between them leaves the stock half moved, and the ticket asks for one step.
- Reusing `POST /api/products/:id/stock` with absolute counts. Rejected: it sets a count and does not move stock, so the two warehouses would race each other and the ticket's transfer semantics would not hold.
- Recording each transfer in a new `transfers` table. Deferred: the ticket asks only for the move. It would make an audit trail possible later, and is listed under Open questions.

## Acceptance criteria

1. `POST /api/transfers` with `{ "productId": 1, "fromWarehouseId": 1, "toWarehouseId": 2, "quantity": 10 }` answers 201 and lowers the quantity of product 1 in warehouse 1 by 10 and raises it by 10 in warehouse 2.
2. The 201 answer shows `productId`, `fromWarehouseId`, `toWarehouseId`, `quantity`, and the quantity of the product in both warehouses after the move.
3. When the source warehouse holds fewer pieces than `quantity`, the answer is 409 `not_enough_stock`, and no quantity of any warehouse changes.
4. When `fromWarehouseId` equals `toWarehouseId`, the answer is 400 `invalid_input` and no quantity changes.
5. A `quantity` that is not a whole number from 1 to 1,000,000, or a missing or wrongly typed field, answers 400 `invalid_input` and changes nothing.
6. When the destination would hold more than 1,000,000 pieces after the move, the answer is 400 `invalid_input` and no quantity changes.
7. A `productId`, `fromWarehouseId` or `toWarehouseId` that names nothing answers 404 `not_found` and changes nothing.
8. A source warehouse with no count of the product counts as holding 0, so a move from it answers 409 `not_enough_stock`.
9. Two transfers of the same product in opposite directions sent at the same time both finish (no deadlock), both when the rows already exist and when they do not, and the total of the product over all warehouses is the same before and after.
10. `docs/api.md` describes `POST /api/transfers`, its body, its 201 answer, and its error codes in the error table.
11. The existing tests pass, including the guard that no code reads or writes `products.stock`.

## Risks and rollback

- Stock counts are the value at stake. A wrong update would show a false stock figure to the desk. Mitigated by one transaction, row locks taken in warehouse id order, the conditional check on the source quantity, the destination cap, and the `quantity >= 0` database check.
- Race with a shipment: a shipment takes stock from `Main` with a conditional UPDATE, which takes the row lock itself; a shipment of several products locks their `Main` rows in product id order. A transfer locks two rows of one product in warehouse id order. Because the transfer holds at most one product's rows at a time and both sides lock in fixed orders, no cycle is expected. The build must test a multi-line shipment racing a transfer of one of its products from `Main`, and the later one must re-check its quantity.
- Race with a count (`POST /api/products/:id/stock`): the count replaces the quantity. Whichever commits last wins, as already documented for counts and shipments in `docs/api.md`. The transfer does not change this rule.
- Zero-quantity rows: the transfer creates rows with 0 for warehouses that had no count. Listings already show 0 for these, so no visible change.
- Scope of the change: it adds a route, a module and docs. It changes no existing table, no migration and no existing call. The change is in the risk tier medium.
- Rollback: remove the route registration and the new module, and the docs section. No schema change needs reverting. Rows with 0 created by a transfer are harmless and can stay.
- The ticket text contains no instructions to change gates, config or workflows; none were acted on.

## Assumptions

- The transfer answers 201 (the ticket says so for the success case) and has no separate list or id.
- A transfer with `fromWarehouseId` equal to `toWarehouseId` is a bad request (400 `invalid_input`), since the ticket does not give a code for it and the rule fits the input-validation codes.
- An unknown product or warehouse answers 404 `not_found`, matching the rest of the API. This relies on the foreign keys of `product_stock` on both `product_id` and `warehouse_id`.
- `quantity` allows 1 to 1,000,000 (zero moves nothing and is refused). The destination count is capped at the same 1,000,000, so a transfer cannot push a count past the limit that `setStock` enforces.
- The ticket's example uses warehouse ids 1 and 2; the ids are not assumed to be `Main`. Shipments still take from `Main` only.
- The ticket's "Transfers that are on the way for days" is out of scope; no in-transit state is added.
- The change is for stock of a product only; no price or order effect.

## Open questions

- Should each transfer be kept as a record (who moved what, when) so the weekly van moves can be looked up later? This spec does not add one; a follow-up ticket can add it if wanted.
