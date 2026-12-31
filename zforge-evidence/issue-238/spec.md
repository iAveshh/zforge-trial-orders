# Read the warehouse of an order over the API (issue-238, #238)

## Problem

The driver app needs the address details of the warehouse that sends an order. Today it reads the whole warehouse list to find that one warehouse.

## Goals

- The driver app gets the warehouse of one order in one call.
- The answer gives the warehouse's id, name, city and phone.
- An order that does not exist gets the same not-found answer as the order itself.
- Customers cannot read the warehouse of an order.

## Non-goals

- No change to the answer of `GET /api/orders/:id` or of `GET /api/orders`: no warehouse field is added there.
- No change to the warehouse list or to the single-warehouse call `GET /api/warehouses/:id`.
- No change to the web pages.

## Design

- Add a route `GET /api/orders/:id/warehouse` in `src/orders/routes.ts`. It is not marked `customerAllowed`, so the router refuses a customer with 403 `not_allowed` before the handler runs (`src/app.ts`, the customer check).
- The handler reads `warehouse_id` of the order. An unknown order gives `notFound('Order')`, the same error as `GET /api/orders/:id`.
- The warehouse itself is read with the existing `getWarehouse` in `src/warehouses/store.ts`, which already returns `id`, `name`, `city` and `phone`.
- An order that is not placed yet has no warehouse (`warehouse_id` is empty until placing). The call answers 404 `not_found` for it (see Open questions).
- `docs/api.md`: add a row for the call to the Orders table, next to `GET /api/orders/:id`, with its access rule.
- Tests in a new file `test/order-warehouse-read.test.ts`, for each acceptance criterion.
- Existing tests need no change. `test/access-gate.test.ts` and `test/access-customer.test.ts` walk every route: without a session the new route must answer 401 or sign-in, and for a customer 403 `not_allowed`; both hold because the route is not customer-allowed. `test/docs.test.ts` and the other doc tests check named sections and rows, not the row count of the Orders table. No existing answer gets a new field, so no `toEqual` test of an answer breaks.
- No migration is needed: the order already stores its warehouse (`db/migrations/012_order_warehouse.sql`).

## Alternatives

- Add the warehouse fields to the answer of `GET /api/orders/:id`. Rejected: a new field on an order breaks every test that compares a whole order answer with `toEqual`, and the ticket asks for its own call.
- Let the driver app call `GET /api/warehouses/:id` with the warehouse id of the order. Rejected: the app would first need the order's warehouse id from another call, so it would still need two calls.

## Acceptance criteria

1. `GET /api/orders/:id/warehouse` answers 200 with the fields `id`, `name`, `city` and `phone` of the warehouse the order ships from.
2. An order id that does not exist answers 404 `not_found` with the same message as `GET /api/orders/:id`.
3. An admin or staff account gets the answer of criterion 1 for any order.
4. A customer account gets 403 `not_allowed`, also for one of its own orders.
5. `docs/api.md` describes the call in the Orders table.

## Risks and rollback

- The call only reads data. It stores nothing and changes no stored data, so no migration is involved.
- The access rule depends on the route not being marked `customerAllowed`. A later edit that marks it would let customers read warehouses of any order. The tests of criterion 4 catch that.
- Rollback: a plain revert of the commit works. It removes the route, the doc row and the new test file. No stored data changes, and no migration file is added.

## Assumptions

- Staff roles are every account that is not a customer (admin and staff), as `GET /api/warehouses` already allows them.
- The fields are the same as the existing `GET /api/warehouses/:id` answer, which already has `id`, `name`, `city` and `phone`.
- The message for a not-yet-placed order is `Warehouse not found`, the existing `notFound('Warehouse')` message.

## Open questions

- Should a draft order show a warehouse? **If you approve:** no. Until the order is placed, the call answers 404 `not_found`, because the warehouse is chosen when the order is placed.
