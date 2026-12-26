# Reserve stock when an order is placed (issue-130, #130)

## Problem

Placing an order holds no stock. It picks a warehouse and succeeds even when that warehouse cannot fill it, so two orders can be promised the same pieces. The shortage shows only when the second one ships.

## Goals

- A placed order holds the pieces of its lines until it is cancelled or shipped.
- An order that cannot be filled from free stock is refused when it is placed.
- The products API and page show how much is available.

## Non-goals

- Reserving for drafts.
- Splitting one order over several warehouses.
- Changing the low-stock mark, the stock report, the overview count, the per-warehouse stock API or the warehouse pages. They keep showing physical stock.

## Design

### Terms

- Stock: the pieces physically counted, as today.
- Reserved: the sum of the line quantities of all orders with status `placed`. In one warehouse, only the placed orders assigned to it count.
- Free (per warehouse): stock in the warehouse minus reserved there.
- Available (per product): stock over all warehouses minus all reserved pieces.

Reserved pieces are computed from the orders, not stored. There is no migration, cancelling and shipping release them by changing the status, and orders already placed count at once.

### Decided by the requester

- An order that no single warehouse can fill is refused with 409 `not_enough_stock`.
- Transfers move free pieces only.
- The products page shows the same available number as the API, also when it is negative.

### Placing

The `wrong_status`, `no_lines` and `no_warehouse` checks stay, ahead of the stock checks. The lines of one product are added up. An order is placed only when both hold:

1. Each product's need is at most its `available`.
2. One warehouse has enough free stock for every product of the order. The order goes to the first such warehouse by name, letter case ignored.

Both are needed: a warehouse with a shortfall (negative free stock) lowers `available` below what another warehouse has free. Otherwise the answer is 409 `not_enough_stock`; the order stays a draft and no date, warehouse or e-mail is saved. This replaces today's fallback to the first warehouse by name.

The message is the first that applies (products taken in code order; `n` never below 0):

- a need above `available`: `Not enough stock of <code>: <n> available, <q> needed`;
- a product that no single warehouse can cover: `Not enough stock of <code>: at most <n> free in one warehouse, <q> needed`;
- otherwise: `No warehouse has enough free stock for the whole order`.

To stop two placements taking the same pieces, the transaction locks the `product_stock` rows of the order's products in all warehouses, in product then warehouse order (the order shipments and returns already follow), and reads available and free stock in a later statement.

### Transfers

A transfer moves free pieces only. After locking its rows it reads the reserved pieces of the source warehouse in a later statement, and answers 409 `not_enough_stock` when `quantity` is more than the free pieces. The message keeps its form; the number "left" is the free pieces, never below 0. This applies to the API and the warehouse page form.

### Shipping, cancelling, counting, returns

- Shipping takes the pieces from the stock of the order's warehouse, as today, and ends the reservation, so available does not change.
- Cancelling a placed order ends the reservation.
- A manual count stays an absolute number and may be set below the reserved pieces. No new order takes pieces in that warehouse, the shortfall also reduces what can be ordered from the others, `available` can become negative, and a shipment still fails when the physical pieces are not there.
- Returns are unchanged.

### Interfaces and documents

- Each product in `GET /api/products` and in the `POST /api/products` answer gets `available`, a whole number that can be negative. `stock` keeps its meaning.
- The products page gets an "Available" column next to "Stock", with the same number as the API.
- README and `docs/api.md` (Products, Stock, Transfers, the place call and the error table) describe the new behaviour.

## Alternatives

- A stored reserved counter or a reservations table: faster to read, but needs a migration and a backfill, and every status change must keep it right.
- Checking only the total over all warehouses: simpler, but an order ships from one warehouse, so it could still be placed and then fail to ship.
- Letting transfers move reserved pieces: placed orders would not really hold their stock.
- Refusing counts below the reserved pieces: a count records what is on the shelf and must be accepted.
- Showing 0 on the page instead of a negative number: hides a shortfall and differs from the API.

## Acceptance criteria

1. `GET /api/products` returns for each product `available`: its stock over all warehouses minus the line quantities of all placed orders. Lines of drafts, cancelled orders and shipped orders are not subtracted.
2. The products page shows each product's available number in its own column, the same number as the API, also when it is negative.
3. Placing an order whose need of a product is more than is available answers 409 `not_enough_stock`; the order stays a draft with no delivery date, warehouse or e-mail.
4. Placing answers 409 `not_enough_stock` when no single warehouse has enough free stock for the whole order, even if the total over warehouses is enough.
5. When every product's need is within `available`, placing picks the first warehouse by name, letter case ignored, whose free stock covers the whole order, with the lines of one product added up.
6. Of two orders placed at the same moment for the same last pieces, one is placed and the other answers 409 `not_enough_stock`.
7. After a placed order is cancelled, its pieces are available again and another order can be placed for them.
8. Shipping a placed order lowers the stock of its warehouse by its pieces and leaves `available` unchanged.
9. A transfer of more than the free pieces of the source warehouse answers 409 `not_enough_stock` and changes nothing.
10. A count below the reserved pieces is accepted, and `available` shows stock minus reserved, also when negative.
11. With Main counted at 1 while 5 pieces are reserved there, and 3 free in East, `available` is -1 and placing an order for 2 pieces answers 409 `not_enough_stock`.

## Risks and rollback

- Orders that could be placed before are now refused, including when stock is split across warehouses. A transfer of free pieces solves the split case.
- Orders already placed count at once. Where they need more than the stock, available is negative and new orders for those products are refused until stock is counted or received, or an order is cancelled.
- Wrong locking could oversell or deadlock; concurrency tests cover placing and transfers.
- Some existing tests place orders beyond stock and expect the shortage at shipping (in the orders, e-mail and warehouse-choice tests). They change on purpose; shipping-shortage cases lower the count after placing. Comments there and in the product-stock tests that say placing reserves nothing become wrong. In the shipment and transfer race test the transfer can no longer win; it is tightened to expect the shipment to succeed and the transfer to get 409.
- Rollback: revert the code. There is no schema or data change.

## Assumptions

- `available` is the total over all warehouses. Because an order ships from one warehouse, placing also needs one warehouse that can fill it.
- "The pieces of its lines" are held in the warehouse chosen at placing.

## Open questions

None
