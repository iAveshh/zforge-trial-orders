# Warehouses: choice at order time (issue-42, #42)

## Problem

Every order leaves from `Main`, also when only `North` has the goods. The order desk cannot say where the goods of a line come from. Shipping takes all stock from `Main` (see `shipOrder` in `src/orders/store.ts`), so an order whose goods sit in another warehouse cannot ship.

## Goals

- The person who takes the order chooses the warehouse of each order line when the line is added, in the order form and through the API (`warehouseId`).
- A line that is not given a warehouse takes `Main`.
- The lines of one order can come from different warehouses.
- The order page shows the warehouse of each line.
- Shipping takes the stock of each line from that line's warehouse, not from `Main`.

## Non-goals

- Moving stock between warehouses (a transfer; another part of the parent feature, issue 39).
- Creating the per-warehouse stock table and its API (already merged in issue-41; this change builds on `product_stock`).
- The stock report (another part of issue 39).
- Changing the warehouse of a line after it is added. A line keeps the warehouse it was given (see Open questions).
- Reserving stock when a line is added or when an order is placed. Stock is checked and taken at shipment, as today.
- Changing prices, tax, invoices or the shipping e-mail text beyond what the order page and shipment need.
- The automatic choice of a warehouse at placement (the parent's rule, not part of this ticket).

## Design

Data:

- New migration `db/migrations/010_line_warehouse.sql` adds `order_lines.warehouse_id integer REFERENCES warehouses(id)`. Existing lines are set to the warehouse named `Main`, after a check that refuses to run unless exactly one warehouse is named `Main` (the same check style as `009_product_stock.sql`). The column is set `NOT NULL` only after the backfill. The `ALTER TABLE` takes a lock on `order_lines` while it runs; deploy timing must allow for this.

API (`docs/api.md`, Orders section and the Stock and Warehouses notes that say shipments take stock from `Main` only):

- `POST /api/orders/:id/lines` takes an optional `warehouseId`, a whole number from 1 to `MAX_ID`. A missing `warehouseId` (no field at all) means `Main`; `null` is refused as `invalid_input`. The input helper in `src/http/input.ts` has no optional mode for ids today, so an optional read is added there or in `src/orders/input.ts`, and the choice of `Main` is a lookup by name inside the transaction.
- `addLine` checks that the warehouse exists inside its transaction, before the insert. An unknown `warehouseId` is answered `not_found` with a message that names `warehouseId`, and no line is added. The foreign key stays as the last guard; it is not what answers the caller.
- `addLine` in `src/orders/store.ts` writes `warehouse_id` in the same single `INSERT ... SELECT` statement as today, so the price and the lock behaviour do not change.
- The lines of every order answer include `warehouseId` and `warehouseName`.
- The `not_enough_stock` wording in `docs/api.md` is updated to name the warehouse, and the Stock section no longer says shipments take stock from `Main` only.

Order page (`src/orders/pages.ts`):

- The line table shows the warehouse name of each line next to the product.
- The add-line form has a warehouse selector listing the warehouses in id order, with `Main` selected by default. The selector only sends the choice; the server decides the result.

Shipping (`shipOrder` in `src/orders/store.ts`):

- The stock needed is summed per `(product_id, warehouse_id)` with `GROUP BY product_id, warehouse_id ORDER BY product_id, warehouse_id`, so the lock order is the query order.
- Each pair is taken with the same conditional update as today (`UPDATE product_stock ... WHERE product_id = $1 AND warehouse_id = $2 AND quantity >= $3`), on that warehouse's row instead of the `Main` row.
- When a pair has too little stock, the conflict message names the product code and the warehouse name, for example `Not enough stock of BOLT-M6 in North: 3 left, 5 needed`. The product and warehouse lookup for the message is done after the failed update, as today. The transaction rolls back, so nothing is shipped.

Tests: the existing test script (`bash scripts/test.sh`) covers the API and the pages. New tests cover the default `Main`, a line in another warehouse, a mixed order shipped from two warehouses, an unknown warehouse refused, a `null` warehouse refused, and a refused shipment that names the warehouse. The test fixtures that create products and stock must be able to place stock in a warehouse other than `Main`.

Repository type: an application with a database migration and a web page; the change is applied by running the migrations in order.

## Alternatives

- Keep one warehouse per order (chosen at placement, as the parent issue 39 suggests). Rejected for this ticket: acceptance criterion 2 asks that the lines of one order can come from different warehouses. The conflict is recorded under Open questions.
- Store the warehouse on the order instead of on each line. Rejected: it cannot give different warehouses to lines of one order, which criterion 2 requires.
- Pick the warehouse automatically (first by name that has everything). Rejected for this ticket: criterion 1 says the person taking the order decides. The automatic rule of issue 39 is not built here.

## Acceptance criteria

1. When a line is added to an order, the form and the API (`warehouseId`) take the warehouse of that line. When no warehouse is given, `Main` is chosen.
2. An order can hold lines from different warehouses at the same time, and the order is still one order with one status.
3. The order page shows the warehouse name of each line.
4. Shipping takes the stock of each line from that line's warehouse, and the stock of the other warehouses is unchanged.
5. A shipment that lacks stock in a line's warehouse is refused with `conflict` and a message that names the product code and the warehouse; no stock is changed and the order stays placed.
6. An unknown `warehouseId` on a new line is refused with `not_found` and names `warehouseId`; no line is added.
7. Existing lines keep their stock source: after the migration, every existing line has the warehouse `Main`, and shipments of existing orders take from `Main` as before.

## Risks and rollback

- Migration risk: the backfill must run before `NOT NULL` is set; the migration fails rather than leave lines without a warehouse. The `ALTER TABLE` lock on `order_lines` is brief on the current data but must be considered at deploy time.
- Rollback: the migration is applied and recorded, and the migration runner refuses changed applied files, so rollback is forward-only. Reverting the code is not enough: lines added in `North` would then ship from `Main`, and stock already taken from `North` is not restored. Undoing this change needs a new forward migration and a stock correction written by a person.
- Stock risk: shipping from several warehouses in one transaction could deadlock with another shipment if the lock order differs. Mitigation: the fixed `(product_id, warehouse_id)` order in the query, and a test with two shipments.
- Behaviour change: an order whose lines name `North` now reduces the count in `North`. Staff who relied on every shipment leaving from `Main` must choose the warehouse of each line.
- Parent conflict: this design contradicts the parent issue 39 rule "We never split an order" (see Open questions). Plan approval must not start until the requester has settled it.
- Risk tier is set by the workflow from the default-branch config and the change paths; this spec does not decide it.
- The ticket text contains no instructions to the agent; nothing in it is acted on beyond the requirements above.

## Assumptions

- The parent issue 39 is read as context for this part. Where the parent and this ticket differ, this spec follows this ticket, pending the requester's answer (see Open questions).
- The warehouse of a line is fixed when the line is added.
- The order page is the existing order detail page in `src/orders/pages.ts`.
- No stock check is made when a line is added; a shipment with too little stock is refused, as it is today.
- The per-warehouse stock table (`product_stock`) from issue-41 is in place on the default branch.

## Open questions

- Blocking before plan approval: the parent issue 39 says "An order always leaves from one warehouse, all lines together ... We never split an order", and that the application chooses the warehouse at placement. This ticket's criterion 2 allows lines from different warehouses, and criterion 1 has the person choose per line. The requester must confirm which rule stands. If the parent rule stands, criterion 2 and the per-line shipping change must be dropped and the spec redrafted.
- Should a line's warehouse be changeable while the order is a draft? Not in this ticket; assumed no.
- Does the order page need a warehouse filter or a warehouse total? Not requested; assumed no.
