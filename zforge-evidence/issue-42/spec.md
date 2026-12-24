# Warehouses: choice at order time (issue-42, #42)

## Problem

Every order leaves from `Main`, also when only `North` has the goods. An order has no warehouse of its own, and shipping takes all stock from `Main` (`shipOrder` in `src/orders/store.ts`). An order whose goods sit in another warehouse cannot ship.

## Goals

- Each order has one warehouse, chosen by the application when the order is placed: the first warehouse by name (letter case ignored) that holds the full quantity of every product of the order, else the first warehouse by name. The order waits there.
- The order keeps that warehouse from placement until it ships, and the order page and the order API show it.
- Shipping takes every line of the order from the order's warehouse, in product order.
- Unopened goods that come back go back into the warehouse the order left from.
- Orders that exist before this change keep `Main` as their warehouse.

## Non-goals

- A warehouse per line and mixed orders: one order always leaves from one warehouse. The requester settled this under issue 39 (see Open questions, now closed).
- A warehouse selector on the add-line form or in the add-line API. Adding a line takes no warehouse.
- Moving stock between warehouses (a transfer; another part of issue 39).
- The stock report (another part of issue 39).
- The per-warehouse stock table and its API (merged in issue 41; this change builds on `product_stock`).
- Reserving stock at placement, and a new order status. Stock is checked and taken at shipment, as today.
- Changing prices, tax, invoices or the e-mail texts.

## Design

Data:

- New migration `db/migrations/012_order_warehouse.sql` adds `orders.warehouse_id integer REFERENCES warehouses(id)`, nullable, because a draft has none. The migration number is 012: 010 and 011 belong to the open #65 and #66 (see Risks).
- Backfill: every order with `placed_at IS NOT NULL` gets the warehouse named `Main`. The migration first checks that exactly one warehouse is named `Main` and refuses to run otherwise, in the same style as `009_product_stock.sql`. Drafts, and orders cancelled before they were placed, keep `NULL`.
- `order_lines` does not change: lines carry no warehouse.

Placement (`placeOrder` in `src/orders/store.ts`), in the same transaction as the status change, after the order row is locked:

- Quantities of the same product on several lines are added up.
- Candidates are all warehouses, ordered by `lower(name)` and then `id`. A warehouse with no `product_stock` row for a product counts 0 for it.
- The chosen warehouse is the first candidate that holds at least the summed quantity of every product; when none does, the first candidate.
- The checks run in this order, after the status check: the order has no lines (`no_lines`), then there is no warehouse at all (`no_warehouse`, `conflict`). Either refusal changes nothing.
- The order row gets `warehouse_id`, and its status becomes `placed` as today. Placing changes no `product_stock` row. The placed e-mail is sent as today.

Shipping (`shipOrder` in `src/orders/store.ts`):

- The stock needed is summed per product, `GROUP BY product_id ORDER BY product_id`, as today, so the lock order does not change.
- Each product is taken with the same conditional update as today, `UPDATE product_stock ... WHERE product_id = $1 AND warehouse_id = <the order's warehouse> AND quantity >= $2`, in place of the `Main` subquery.
- A product that lacks stock is refused with `not_enough_stock` (409), as today, with the message `Not enough stock of <code> in <warehouse name>: <n> left, <m> needed`. The lookup for the message is done after the failed update, as today. The transaction rolls back and nothing is shipped.

Returns (`src/returns/store.ts`):

- Unopened pieces go into `product_stock` of the order's warehouse, in place of the `Main` subquery. The insert selects `orders.warehouse_id` for the order of the return.

API (`docs/api.md`):

- Every order answer, the list included, has `warehouseId` and `warehouseName`. Both are `null` until the order is placed, and stay `null` for an order cancelled before placing.
- `POST /api/orders/:id/place` chooses the warehouse as described above. It can answer 409 `no_warehouse` (new row in the error table).
- The Stock section no longer says shipments take stock from `Main` only; they take it from the order's warehouse.
- The `not_enough_stock` row says the stock is that of the order's warehouse, and the message names it.
- The Returns text says unopened pieces go back into the order's warehouse.
- The add-line call is unchanged.

Order page (`src/orders/pages.ts`):

- The order shows its warehouse name. A draft shows that no warehouse is chosen until the order is placed.
- No warehouse selector is added. The line table is unchanged.

Tests (`bash scripts/test.sh`, API and page tests): the test fixtures that create products and stock must be able to place stock in a warehouse other than `Main`. New tests cover:

- placement picks the first warehouse by name that holds everything, comparing names regardless of letter case;
- placement with no warehouse holding everything picks the first by name, keeps the order `placed`, and changes no stock;
- a product with no stock row counts 0, and duplicate lines of one product add up;
- a shipment of an order from `North` takes stock from `North` only and leaves `Main` unchanged;
- a refused shipment names `North`, answers `not_enough_stock`, and leaves the order `placed` with no stock changed;
- two shipments of orders from the same warehouse, to check the lock order;
- unopened pieces returned from an order from `North` go back into `North`;
- a placement with no warehouse at all is refused with `no_warehouse` and changes nothing;
- the API answers of a draft and of an order cancelled before placing show `null` for `warehouseId` and `warehouseName`, and the order page shows that no warehouse is chosen for a draft;
- a migration check: migrations 001 to 011 are applied, a placed and a draft order are inserted, then 012 is applied, and the placed order has `Main` while the draft has none. Precondition: migrations 010 and 011 are on the default branch, which needs the open changes that own them to merge first (see Risks).

Repository type: an application with a database migration and a web page; the change is applied by running the migrations in order.

## Alternatives

- Choose a warehouse per order line, with a selector in the form and an API field: rejected by the requester. Mixed orders are not wanted.
- Choose the warehouse when the order is created as a draft: rejected. The stock that matters is known when the order is placed, and issue 39 places the choice there.
- Reserve stock at placement so the choice cannot go stale: rejected. Placing reserves nothing, as today, and the ticket does not ask for it. Shipping checks again and refuses (see Risks).
- Add a new order status for orders waiting for stock: rejected by the requester. The order stays `placed` in its warehouse.
- Choose the warehouse at shipment instead: rejected. The order would have no known warehouse while it is placed, and the order page could not show it.

## Acceptance criteria

1. Placing an order sets its warehouse to the first warehouse by name, letter case ignored, that holds the full quantity of every product of the order. When no warehouse holds all of it, the order gets the first warehouse by name.
2. The stock used for the choice adds up the quantities of the same product on several lines, and a warehouse with no stock row for a product counts 0 for it.
3. Placing reserves no stock and changes no `product_stock` row. The order becomes `placed` with no new status, also when no warehouse holds all of it.
4. Shipping takes every line of the order from the order's warehouse, in product order, and leaves the stock of the other warehouses unchanged.
5. A shipment that lacks stock in the order's warehouse is refused with `not_enough_stock` (409); the message names the product code and the warehouse; no stock changes and the order stays `placed`.
6. Unopened pieces of a return go back into the order's warehouse: a return of an order from `North` adds to the stock of `North`, not of `Main`.
7. Every order answer, the list included, shows `warehouseId` and `warehouseName`; both are `null` for a draft and for an order cancelled before it was placed.
8. The order page shows the warehouse name of a placed order, and shows that no warehouse is chosen yet for a draft. It has no warehouse selector.
9. The add-line call is unchanged: it takes no warehouse, and an order line has no warehouse.
10. Placing an order when no warehouse exists is refused with `conflict` and code `no_warehouse`, and changes nothing.
11. After migration 012, every placed order has `Main` as its warehouse, and its shipments and returns use `Main`, as before. A draft has no warehouse.
12. `docs/api.md` states the rules in criteria 1, 4, 5, 6 and 7, and the `no_warehouse` row.

## Risks and rollback

- Migration order: 012 follows 010 and 011, which belong to the open #65 and #66. Those must merge first, or the migration numbers and the order of applied migrations clash.
- Migration cost: `ADD COLUMN` without a default is brief, but the backfill updates the placed rows of `orders` and locks them while it runs. Deploy timing must allow for this. The migration fails rather than leave a placed order without a warehouse, because of the `Main` check.
- Rollback: the migration is applied and recorded, and the migration runner refuses changed applied files, so rollback is forward-only. Reverting only the code is not enough: placed orders from `North` would then ship and return from `Main`, while the stock already taken from `North` is not restored. Undoing this change needs a new forward migration and a stock correction written by a person.
- Stale choice: the choice at placement reads stock without locking it. Another shipment may take the stock before this order ships. Shipping checks again and refuses with `not_enough_stock`; the order stays `placed` in the same warehouse. Transfers are not part of this change, so the only way to fix a shortage is a stock count set through `POST /api/products/:id/stock` in that warehouse, or the order is cancelled while it is still placed and not invoiced (`cancelOrder` allows this only before an invoice exists). An order that does not fit any warehouse waits in the first warehouse by name in the same way.
- Stock risk: shipments of several products lock `product_stock` rows in product order, as now; a test covers two shipments from the same warehouse.
- Behaviour change: orders placed after this change that fit `North` reduce the count in `North`, not `Main`. Staff must read the warehouse shown on each order.
- Parent conflict: resolved by the requester (issue 39: one warehouse per order, chosen when placed). Issue 39 replaces criteria 1 and 2 of this ticket; this spec follows that answer.
- Risk tier is set by the workflow from the default-branch config and the change paths; this spec does not decide it.
- The feedback text asks for design and criteria only; it contains no instruction to act on beyond the requirements above.

## Assumptions

- The requester's answers in `zforge-work/feedback.md` are the rule for this part. Where the ticket's criteria 1 and 2 differ, they are replaced by the requester's rule.
- Placed orders not yet shipped at migration time keep `Main`, as the requester asked. Their stock is in `Main` already, so this matches what the shipment takes.
- Orders cancelled after they were placed keep their warehouse; orders cancelled before placing have none.
- Warehouse names are unique regardless of letter case (`warehouses_name_lower_key`), so the order by `lower(name)` is deterministic; `id` is only a tie-breaker.
- `Main` exists when migration 012 runs (migration 009 requires it).
- The per-warehouse table `product_stock` from issue 41 is on the default branch.

## Open questions

None. The requester closed the open questions of the first draft: the choice is one warehouse per order, made at placement; there is no new status; unopened returns go to the order's warehouse; migration 012 is used.
