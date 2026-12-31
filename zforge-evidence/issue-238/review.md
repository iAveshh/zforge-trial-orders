# Review of the warehouse call for orders

The change does what the spec asks. Each acceptance criterion has a passing test. No finding blocks the change.

## Scope of the change

The change touches three files: the order routes, one new test file and one row of the API document. Nothing else in the code changed. Against the base commit 4dda690, the branch differs only by these three files and the zforge evidence folder for this change. The spec's three ticket asks are covered by the criteria.

## Spec compliance

- AC1 (200 with `id`, `name`, `city`, `phone`): the test "answers the warehouse of a placed order to an admin account, with exactly four keys" passes.
- AC2 (unknown order gets the same 404 as the order call): the test "answers an unknown order with the same error as GET /api/orders/:id" passes.
- AC3 (admin and staff read the warehouse of a placed order): the admin and staff tests pass. A draft order answers 404, as approved in the spec.
- AC4 (customer gets 403 `not_allowed`, also for its own order): the customer test passes.
- AC5 (the API document describes the call): the row is there, and a test checks it.

## Correctness

- The route is not open to customers, so the router refuses a customer before the handler runs. The existing access tests walk every route and still pass.
- A draft order has no warehouse. The call answers 404 `not_found` with `Warehouse not found`, as the spec chose.
- The call only reads data. No table, migration or existing answer changed.

## Code quality

- Nit, left open: in `src/orders/routes.ts` the new import sits before the products import, so the list is not in alphabetical order. It does no harm and is not fixed here, because a fix would need the tests run again.
- No dead code and no unrelated changes.

## Edge cases and errors

- Unknown order: covered by a test.
- Order not placed yet: covered by a test.
- Customer on its own order and on another customer's order: covered by a test.
- A stored warehouse id with no matching warehouse row: not tested. The app has no code that deletes a warehouse, so this is not a new risk.
