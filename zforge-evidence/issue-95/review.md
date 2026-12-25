# Review: show the order counts per status (issue-95)

Reviewed the diff of this branch against `main` after the merge of the other tickets: `src/orders/status.ts`, `src/orders/pages.ts`, `src/orders/routes.ts`, `test/orders-status-counts.test.ts`. The current `src/orders/pages.ts` also holds the status filter links (issue-89), the paging links (issue-91), the City and Lines columns (issue-88, issue-90) and the `Totals` import from `src/pricing/totals.ts` (issue-101); these were read to check for clashes.

## Spec compliance

- AC1 (one `<p>` line directly above the table, after the link paragraph, exact text): the line is rendered after the link paragraph and after the status filter links, directly above the table. The test `is a line directly after the link paragraph and directly before the table (AC1)` checks the text and that the line sits directly before `<div class="table">`. Met, with one layout note under "Other notes": the status filter links now sit between the link paragraph and the line.
- AC2 (counts equal the orders the viewer may see, staff and customer): `countByStatus` runs on the `listOrders(pool, customerOf(account))` result, the same scoped list the table uses. Tests: `counts all orders for staff, and the four numbers sum to the orders listed (AC2, AC5)`, and the two customer tests. Met.
- AC3 (same line for every sort): the counts are taken before `sortOrders` and before the status filter. Test: `shows the same line for every sort (AC3)`. Met.
- AC4 (zero for empty statuses and for an empty list): `countByStatus` starts each status at 0. Tests: `shows 0 for a status with no orders (AC4)`, `shows zero for every status (AC4)`. Met.
- AC5 (the four numbers sum to the visible orders): test `counts all orders for staff, and the four numbers sum to the orders listed (AC2, AC5)`, and the customer tests. Met.
- AC6 (a customer's line counts only that customer's orders): the two customer tests, one per customer, check their own numbers. Met.
- AC7 (new test file; the existing tests still pass): `test/orders-status-counts.test.ts` exists. The full suite passes on the current branch: 98 test files, 1405 tests, plus the invoice-service check; `npm run build` passes. Met.

## Correctness and code quality

- Each requirement has a test. Edge cases (empty list, zero status, each sort, two customers) and the customer scope are covered.
- No dead code: `countByStatus` is used once in `src/orders/routes.ts`. It is pure and has no database access.
- No unrelated changes in the source diff: the diff touches `status.ts`, `pages.ts`, `routes.ts` and the new test file.
- The counts are numbers from the server and go through the `html` template.
- The `counts` argument of `ordersPage` is optional, so the other callers of `ordersPage` (paging, status filter tests) are unaffected.

## Other notes (open)

- Layout clash (open, not fixed): the spec (Design, AC1) says the line goes directly after the link paragraph. Since the status filter links were added (issue-89), a `<p class="statuses">` paragraph sits between the link paragraph and the count line. The line is still directly above the table, which is the stated goal. The test name `is a line directly after the link paragraph` is therefore loose: the regex accepts any paragraph before the line. Resolution: left open. The spec owner should say whether the count line belongs above the status links (directly after the link paragraph) or below them (directly above the table). No code was changed for this.
- Stale test record (open, handled by the workflow): `test-output.txt` and `test-result.json` in the evidence folder show 85 test files and 1305 tests from before the merges. This verify run re-ran `bash scripts/test.sh` on the current branch: 98 test files and 1405 tests, all passing, and `npm run build` passes. The workflow reruns the tests after this run and overwrites those files.
- No finding was fixed in the code during this review, so nothing was committed for it.

Findings: 1 open layout note (see above); no defect in the change itself.
