# Review of issue-91 (verify stage)

## Spec compliance

- Acceptance criteria 1 to 10 of `zforge-evidence/issue-91/spec.md` were checked against `src/orders/paging.ts`, `src/orders/pages.ts` and `src/orders/routes.ts`, and against the tests in `test/orders-paging.test.ts` and `test/orders-page-links.test.ts`. Each criterion has a test; the customer case (criterion 8) is `shows only the own orders of the customer, paged...`.
- Criterion 9 (API and CSV keep all orders) is covered by `lists all 120 orders in the API and in the CSV`.
- Criterion 10 (sort header links carry no `page`) is covered by `keeps the page out of the header sort links`.

## Merge with issue-89 (status filter) and issue-103 / issue-89 specs

- Sort links keep `status` and drop `page` (`listHref` in `pages.ts`): this satisfies issue-89 criterion 5 and issue-91 criterion 10 together.
- Paging links keep every query parameter, including `status` (`pageHref`): this satisfies issue-91 criterion 4 for the filtered list. This was not tested before this run; a test was added (see Findings).
- The status row sits above the table and the paging row below it, so the two layouts do not collide. Both use separate `<p>` elements.
- Names: the `Paging` type, the `lastPage` function and the `Paging.lastPage` field do not clash; the route uses a local `pages` variable for the count.
- issue-103 (request logging) adds logging at the server boundary and does not touch the order list; the logged path excludes the query string, so the new `page` parameter does not reach the log.
- No number or rule of issue-89 or issue-103 contradicts this change.

## Correctness and code quality

- `parsePage` returns 1 for no `page`, null for every invalid value, and rejects repeated `page` parameters. Covered by the invalid-page test.
- The route slices after sorting, so the total sort is consistent across pages. Covered by the total-sort test.
- `ordersPage` keeps the `shown` guard: a null or past-the-last page shows no rows. Redundant with the route slice but harmless.
- No dead code was found in the changed files. No unrelated changes: the only test edit to existing code is `test/orders.test.ts`, which now compares the first 50 API orders to the page, as criterion 1 requires.

## Findings

1. (Fixed and committed) The paging links were not tested with the `status` filter, although the merge makes `status` a parameter the links must keep. Added `keeps the status filter in the page links of a filtered list` to `test/orders-paging.test.ts`. Committed as 3b93255 and pushed to `zforge/issue-91`. The full suite passes after the change.
2. (Open, no acceptance criterion affected) The issue-89 design text said `ordersPage` gains an active sort key parameter. The merged `ordersPage` takes no sort key; the sort links are fixed keys and the old `sort` parameter was never read. This is a design-text difference, not a behaviour change. Left as is.

## Test run

- `bash scripts/test.sh`: typecheck, vitest and the trailing pytest step exit 0 after the fix (97 test files, 1395 tests).
- `npm run build`: exit 0.
- The workflow's recorded `test-output.txt` shows 92 files and 1353 tests from its own run; the workflow will rerun the tests after this run.
