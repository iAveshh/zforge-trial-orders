# Review: the warehouse of an order

The change does what the spec asks. On the present code, this run's tests pass: 159 test files and 2037 tests. The build prints no errors. Nothing needs fixing.

## Spec check

- Every acceptance criterion has a test, and every test passed. The AC3 test covers placed orders; see the note below.
- AC1: a placed order returns the warehouse with four fields: `id`, `name`, `city` and `phone`.
- AC2: an unknown order gets the same error as the order itself.
- AC3: an admin or staff account gets the answer for a placed order. The spec says "any order"; a draft answers 404 as the spec decides, so this is not a gap.
- AC4: a customer gets 403 `not_allowed`, also for its own order.
- AC5: the API document has a row for the call in the Orders table.
- A draft order that is not placed yet gets 404 `not_found` with `Warehouse not found`, as the spec decides.

## Correctness

- The call returns exactly four fields. The plan's first sketch of the route returned the whole warehouse, hours included. The spec asks for four, so the narrower answer is correct.
- A draft has no warehouse, so the call gives the not-found answer.
- `src/orders/routes.ts` has not changed since the security review commit, `b30fafb`.

## Code quality

- The route and the new test file contain no dead code and no unrelated lines.
- The documentation test checks the row for its start and its two error codes. It does not count rows.

## Documentation

- The API document keeps the text that other changes brought: the opening-hours sentence and the city-filter sentence in the Warehouses section.
- The new row sits after the row for the order itself.

## Open

- Not fixed, left for a person: the branch also carries a warehouse city filter from an earlier change. It is not on the default branch yet, so merging this pull request would ship it too. It is unrelated to this change. Removing it would rewrite the branch, so a person decides.

## The city filter, as read in this review

- The branch also carries the warehouse city filter from an earlier change.
- The list route reads the `city` query, trims it, and passes it to a store function. That function matches the city in lower case, ignores spaces at the ends, and binds the value as a query parameter.
- The filter's test file covers the matching rules, the empty list for a partial or unknown city, `%` and `_` as plain characters, and a blank city giving the full list. These tests pass on the present code.
- My own read of this part finds no security issue: the value is a bound parameter, and the route adds no data to the answer. This is my reading only. No security scan was run on it.
