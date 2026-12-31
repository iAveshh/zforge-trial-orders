# Review of the warehouse call for orders

The change does what the approved spec asks, and each acceptance criterion has a passing test. One clash with the earlier change on opening hours is open for the spec owner (see below).

## Scope of the change

The change touches three files: the order routes, one new test file and one row of the API document. Nothing else in the code changed. The branch also carries main's changes from issue-236 (opening hours of a warehouse). Those are not part of this change, and were kept as they are.

## Spec compliance

- AC1 (200 with `id`, `name`, `city`, `phone`): met. The answer has exactly these four fields. The test "answers the warehouse of a placed order to an admin account, with exactly four keys" passes. The plan's test also expects exactly four keys.
  - History: the merge-resolution commit `ca6e844` had added `hours` to this call and changed the test to five keys. That was a change to an approved expectation. The repair commit `b30fafb` ("Return the four fields of the order warehouse call (issue-238)") restores the four fields in the route, the test and the docs row. It changed no other file.
  - The spec text was not amended.
- AC2 (unknown order gets the same 404 as the order call): met. The test "answers an unknown order with the same error as GET /api/orders/:id" passes.
- AC3 (admin and staff read the warehouse of a placed order): met. The admin and staff tests pass. A draft order answers 404, as approved in the spec.
- AC4 (customer gets 403 `not_allowed`, also for its own order): met. The customer test passes.
- AC5 (the API document describes the call): met. The row is in the Orders table with the four fields, and a test checks it.

## Open clash with issue-236 (for the spec owner)

- issue-236's goal says every warehouse answer of the API shows its opening hours. This call does not show them, under the approved four-field spec. So the call and the warehouse-by-id answer now differ on that point.
- issue-236's own acceptance criteria name only the two warehouse endpoints, so they are not broken.
- This is not resolved here. Adding a field would break the approved criterion. The spec owner must decide whether this call should carry opening hours, and amend the spec if so. Status: open.

## Other clashes with issue-236

- Same name: no clash in the code. Both changes use `hours` with the same meaning where it appears.
- Rules: no rule of issue-236 is broken. Its design says three endpoints return a whole warehouse. This order endpoint is a fourth, and returns four fields rather than a whole warehouse. The design count is out of date. issue-236's spec was not edited.
- Data: this change writes nothing. It adds no migration, so migration 032 of issue-236 is not affected.
- Layout: the warehouse page is not touched here.
- Whole-answer tests: the tests that compare a whole warehouse answer with `toEqual` belong to issue-236 and are unchanged. None breaks, since the suite passes.

## Correctness

- The route is not open to customers, so the router refuses a customer before the handler runs. The existing access tests walk every route and still pass.
- A draft order has no warehouse. The call answers 404 `not_found` with `Warehouse not found`, as the spec chose.
- The call only reads data. No table, migration or stored answer changed.

## Code quality

- Nit, open: in `src/orders/routes.ts` the new import of `getWarehouse` sits between the pricing and products imports, so the list is not in alphabetical order. It does no harm. It is not fixed here.
- Nit, open: the new route calls `getOrder` only to read `warehouseId`. That function also reads the shipment, the invoice and the delivery note. A smaller query would do. The cost for one order is small.
- Nit, open: the paragraph in `docs/api.md` above the Orders table says "The calls below return the order". The new row returns a warehouse, not an order. The `GET /api/warehouses/:id` row already sat under that sentence before this change, so the paragraph was loose already. Status: open, not changed.
- No dead code and no unrelated changes.

## Edge cases and errors

- Unknown order: covered by a test.
- Order not placed yet: covered by a test.
- Customer on its own order and on another customer's order: covered by a test.
- A stored warehouse id with no matching warehouse row: cannot arise. Migration `012_order_warehouse.sql` makes `orders.warehouse_id` a foreign key to `warehouses(id)`, so a warehouse with orders cannot be removed. A search of `src` and `db` finds no statement that deletes a warehouse. A search of `db/migrations` finds no later migration that drops or changes that constraint.

## Earlier AI review and end-to-end check: not current

- The AI review on record (`ai-review.json`, 06:09) reports green. The end-to-end check (`review-e2e.md`) is from the same time. Both predate the merge `ca6e844` (07:03) and the repair `b30fafb`. Their answer bodies show five fields. So they are not current, and the AI review is not green on the present code.
- This run did not repeat them.

## Test results

On the present code, after the repair, the test command passed: 158 test files and 2032 tests. The build passed with no errors. The earlier `test-output.txt` predates the merge and the repair; zforge reruns the tests on the final code.

Note on order of work: I changed the route before the test. So I did not watch the four-key test fail on the five-field code first.
