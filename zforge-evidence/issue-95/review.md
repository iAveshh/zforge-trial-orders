# Review: show the order counts per status (issue-95)

Reviewed the diff against `origin/main`: `src/orders/status.ts`, `src/orders/pages.ts`, `src/orders/routes.ts`, `test/orders-status-counts.test.ts`.

## Spec compliance

- AC1 (one `<p>` line after the link paragraph, before the table): `src/orders/pages.ts` adds the `<p>` directly after the link paragraph. The test in `test/orders-status-counts.test.ts` checks the exact position and text. Met.
- AC2 (counts equal the orders the viewer may see, staff and customer): `countByStatus(orders)` runs on the `listOrders(pool, customerOf(account))` result. Tests cover staff and two customers. Met.
- AC3 (same line for every sort): the counts are computed before `sortOrders`, and a test checks `customer`, `date` and `total`. Met.
- AC4 (zero for empty statuses and for an empty list): `countByStatus` starts every status at 0. Tests cover both cases. Met.
- AC5 (four numbers sum to the visible orders): a test checks the sum for staff, and the customer tests check their counts. Met.
- AC6 (a customer sees only their own counts): the customer tests use two customers with different orders. Met.
- AC7 (new test file, existing tests still pass): `test/orders-status-counts.test.ts` exists. The full suite passed (1305 tests, 85 files), as recorded in `test-result.json`. Met.

## Correctness and code quality

- No requirement is without a test. Edge cases (empty list, zero status, sort) and the customer scope are covered.
- No dead code. `countByStatus` is used once. `Status` and `STATUSES` are used as the spec asks.
- No unrelated changes: the diff touches only the orders list, its test and the evidence folder.
- Counts are numbers from the server, written through the `html` template.

Findings: none. Nothing was changed in the code during this review, so nothing was committed.
