# Review: issue-95, show the number of orders in each status

## Spec compliance

- AC1 (one `<p>` line directly above the table, after the link paragraph, text `N draft, N placed, N shipped, N cancelled`): met. `ordersPage` renders the line before `<div class="table">`; the test `is a line directly above the table, after the link paragraph (AC1)` checks it. The status-link paragraph added by issue-89 sits between the link paragraph and the line. See finding 1.
- AC2 (counts equal the orders the viewer may see, staff and customer): met. `countByStatus(scoped)` runs on `listOrders(pool, customerOf(account))`, the same scoped list as the table. Tests cover staff (2/3/1/1 over 7 orders) and both customers.
- AC3 (counts unchanged by sort): met. Counts are taken before `filterByStatus` and `sortOrders`; the test loops over `customer`, `date` and `total`.
- AC4 (zero for empty statuses, all zero for an empty list): met. `countByStatus` initialises all four keys to 0; tests cover `0 placed, 0 shipped, 0 cancelled` and the empty list.
- AC5 (sum equals visible orders): met. Test checks the sum against the 7 orders listed by `/api/orders`.
- AC6 (customer sees only own orders' counts): met. Customer tests return `2 draft, 1 placed, 1 shipped, 0 cancelled` and `0 draft, 2 placed, 0 shipped, 1 cancelled`, and check the row count of each.
- AC7 (new test file covers AC1 to AC6; the listed existing tests still pass): met. `test/orders-status-counts.test.ts` exists with 10 tests. `test-output.txt` shows the full suite passing (98 files, 1405 tests), including the listed existing files.

## Correctness and code quality

- `countByStatus` is pure, typed on `Pick<OrderSummary, 'status'>`, and has no dead code.
- `ordersPage` takes `counts` as an optional last argument. The existing callers that pass no counts keep their output. The only caller that passes counts is the `GET /orders` handler.
- Each count is written through the `html` template, so escaping is unchanged. The values are numbers and the statuses are the fixed `STATUSES` strings.
- No schema change, no new route, no new dependency. CSV and JSON outputs are not touched.
- No unrelated changes in `src/` or `test/`. The `zforge-evidence/issue-95/` folder holds the workflow's own evidence files.

## Clashes with merged tickets

Checked against the specs of issue-88, 89, 90, 91, 96, 101, 102, 103, 104 and 106:

- issue-89 (status filter) added the `statusLinks` paragraph. The new line is placed after it. Layout is covered by finding 1.
- issue-91 (paging) added the `paging` argument. The counts are taken from the full scoped list before paging, so they are the same on every page. The line is not part of the paging links.
- issue-88 and issue-90 add table columns. They do not touch the line.
- issue-101 moved `orderTotals` and `Totals` to `totals.ts`. `countByStatus` uses no totals code.
- issue-102 changed `orderTotals`. No clash.
- issue-103 (request logging) and issue-106 (`shortCode`) touch other files. No clash.
- issue-104 (csv-stringify) and issue-96 (discount code) touch the CSV and order input. No clash with the counts line.
- No duplicate names: `countByStatus` is defined once, in `src/orders/status.ts`. No other file defines a `counts` argument for `ordersPage`.

## Findings

1. Open (nit). Layout wording is stale. The spec Design says the line sits "directly after the existing link paragraph". Since issue-89 added the status-link paragraph, the line is after that paragraph instead. AC1 still holds, because it says "after the link paragraph" and "directly above the table", and the current placement satisfies both. Resolution: left open. No code change. A person may update the Design wording, since the spec is an approved gate document.

No other findings. The ticket and specs of the merged tickets contain no instructions that were acted on.
