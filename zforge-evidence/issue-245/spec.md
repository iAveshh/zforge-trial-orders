# Count the orders of a warehouse over the API (issue-245, #245)

## Problem

The planner opens every order to see how much work a warehouse has. There is no single number to read.

## Goals

- A staff or admin account gets the number of orders of one warehouse with one request.
- The number counts the orders that have shipped from that warehouse.
- A warehouse with no orders shows 0.
- A customer account cannot read the number.

## Non-goals

- No page or screen for the number. The ticket leaves the pages out of scope.
- No split of the number by status, date or customer.
- No change to the order list, the orders themselves or the stored data.

## Design

Add one read-only route, `GET /api/warehouses/:id/order-count`, to the warehouse routes in `src/warehouses/routes.ts`. It answers `{ "count": n }`.

The handler first loads the warehouse with the existing `getWarehouse` in `src/warehouses/store.ts`. An unknown id therefore gets the same 404 `not_found` that `GET /api/warehouses/:id` gives. Only then does it count the orders whose `warehouse_id` is that warehouse and whose status is `shipped`. The count is one query in `src/warehouses/store.ts`. The database returns a count as text, so the store converts it to a number.

Access follows `GET /api/warehouses`. No role check is added. The route is not marked `customerAllowed`, so the access gate in `src/app.ts` answers a customer with 403 `not_allowed`. A signed-out caller gets 401, as on every other route.

No existing answer changes. The change adds a route and no field to any warehouse, order or customer answer, so no `toEqual` comparison breaks. The typed route lists in `test/access-gate.test.ts` stay right, because the new route is neither open nor customer-allowed.

Documents to update: `docs/api.md`. The `GET /api/warehouses/:id` row is in the call table under "## Orders", not under "## Warehouses". Add the new row beside it, in the same form, and name the route in the `not_found` and `not_allowed` rows of the "## Errors" table. No existing test checks the warehouse rows of `docs/api.md`, so none breaks; the tests that read that file (for example `test/orders.test.ts` and `test/docs.test.ts`) check other rows.

Tests to add: a new file `test/warehouse-order-count.test.ts`, covering the acceptance criteria. It creates a warehouse, places orders from it, ships some, and checks the count with draft, placed and cancelled orders present.

## Alternatives

- Reuse `GET /api/orders` and count on the client. Rejected: the planner still loads every order, and the list answers are much larger.
- Count placed orders as well as shipped ones. Not the default: the ticket says "sent", so only shipped orders count, and the question stays open below.
- Add the count to `GET /api/warehouses`. Rejected: it changes every warehouse answer, and the project notes warn that many tests compare those answers whole.

## Acceptance criteria

1. `GET /api/warehouses/:id/order-count` answers 200 with `{ "count": n }`, where `n` counts the orders whose warehouse is that warehouse and whose status is shipped.
2. Draft, placed and cancelled orders are not counted.
3. A warehouse without orders answers `count` 0.
4. An id that names no warehouse answers 404 `not_found`, as `GET /api/warehouses/:id` does.
5. An admin or staff account may call the route; a customer account gets 403 `not_allowed`; a signed-out caller gets 401.

## Risks and rollback

- No stored data changes and no migration is added. A plain revert of the commit is a safe rollback: it removes the route, the store function, the docs rows and the new test file, and nothing else depends on them.
- The count scans the orders table by `warehouse_id`. Migration `012_order_warehouse.sql` adds that column and no migration adds an index on it, so the count reads every order row. An index is a later change, not part of this one.
- The number is not personal data: it shows no customer and no order contents.

## Assumptions

- "Sent from the warehouse" means an order that has shipped from that warehouse: status `shipped`. A cancelled order never ships, so it is not counted either.
- A malformed id answers the same 404 as an unknown one, as `GET /api/warehouses/:id` does today.
- Jira is not configured for this project, so the title has no Jira id.
- The count uses shipped orders only, as the default. The ticket says "sent", which can also mean placed; that question is open below.

## Open questions

- Should placed orders that have not shipped count? **If you approve:** no, only shipped orders count.
- Should cancelled orders count? **If you approve:** no, only shipped orders count.
