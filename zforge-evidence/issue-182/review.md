# Review of issue-182: remove a line from a draft order

Reviewed the diff against the default branch: store, routes, input, page, API documentation, tests and the test configuration.

## Spec compliance

Every acceptance criterion is met and has a test, or for criterion 10 a documentation test.

## Correctness

- `removeLine` locks the order before reading its status, so removing and placing the same order take turns. A test covers the lock.
- The delete names both the line id and the order id, so a line of another order cannot be removed.
- Unknown order, unknown line, non-draft order and malformed `lineId` each answer the code the spec names.
- A draft has no invoice, return or e-mail that refers to its lines, so the delete does not break a reference.
- Removing the last line leaves a draft that placing refuses with `no_lines`.

## Findings

1. A space was missing after `=` in the `readShipment` declaration in `src/orders/input.ts`, introduced by this change. Resolved: fixed and committed; the test command and the build command passed afterwards.
2. Open, minor: every Remove button has the same accessible name and the new column header is empty. The product name in the same row gives the context. The spec asks for a button named `Remove`, so this is left as it is.

No dead code and no unrelated changes found.

## Not verified

The page was not looked at in a browser; its markup is checked by tests.
