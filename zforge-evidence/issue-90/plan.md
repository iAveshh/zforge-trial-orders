# Plan: Show the number of lines in the order list (issue-90)

Tier: medium. Spec: `zforge-evidence/issue-90/spec.md` (approved). Tasks: 3.

Test-first: Task 1 writes the failing tests. Task 1 is not committed on its own: its test edits are committed together with Task 2, so the one commit of this run goes from green to green. Task 2 makes the source change and ends with the tree green. Task 3 is the final check.

## Facts from the code (checked while planning)

- `src/orders/routes.ts` builds the `/orders` rows (lines 97-103). It is the only caller that builds `ListedOrder` rows. A search for `ListedOrder`, `sortOrders` and `ordersPage` found: `src/orders/sort.ts`, `src/orders/pages.ts`, `src/orders/routes.ts`, and `test/sort.test.ts` (its `order()` helper builds a `ListedOrder`, so it needs the new field or the type check fails).
- `test/orders.test.ts` has a `listed()` helper (around line 392) that reads the Total cell as the first `<td class="number">` after the customer name. Once `Lines` sits before `Total`, that helper would read the Lines cell. Task 1 changes it to read the cell just before `</tr>`.
- `test/orders.test.ts` line 385 checks the Total header markup; it stays valid.
- `test/access-pages.test.ts` line 36-45: the test `shows the orders list with no New order link and no form` already reads `/orders` as customer `a` (`a.token`). The customer view is checked there.

## Task 1: Tests for the Lines column (write first; they must fail)

Files: `test/orders.test.ts`, `test/access-pages.test.ts`, `test/sort.test.ts`.

1. `test/orders.test.ts`: change the `listed()` regex (line 392) so `total` is the last `<td class="number">` of each row: `[\s\S]*?<td class="number">([^<]*)<\/td>\s*<\/tr>`.
2. `test/orders.test.ts`: add a `describe('the Lines column')` block with these `it` blocks (no others):
   - `shows the Lines header between Delivery and Total`: the list HTML matches `/<th>Delivery<\/th>\s*<th class="number">Lines<\/th>\s*<th class="number"><a href="\/orders\?sort=total">Total<\/a><\/th>/`.
   - `shows the number of lines, not the sum of quantities`: create an order with two lines of two different products, quantities 2 and 5. Its row's Lines cell is `2`. Use the existing `newProduct` and `app.post` helpers. Find the row by `href="/orders/<id>"` and read the cell with a regex.
   - `shows 0 for an order with no lines`: an order with no lines has Lines cell `0`.
3. `test/access-pages.test.ts`: in the test `shows the orders list with no New order link and no form` (lines 36-45), add `expect(answer.text).toContain('<th class="number">Lines</th>');`.

Test-only file edits in this task: `test/orders.test.ts`, `test/access-pages.test.ts`. `test/sort.test.ts` is NOT edited here (see Task 2).

Run: `bash scripts/test.sh`. Expected result: the type check passes; the new Lines tests fail (no column yet); every other test passes. Do not commit yet; Task 2 commits.

## Task 2: Show the Lines column (implementation; ends green)

Files: `src/orders/sort.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`, `test/sort.test.ts`.

0. `test/sort.test.ts`: add `lineCount: 0` to the object that the `order()` helper returns (line 5-18). No expectation changes. Done in this task, after the field exists in step 1, so the type check passes.
1. `src/orders/sort.ts`: add `lineCount: number` to `ListedOrder`. Update its doc comment to: `/** An order of the list, with the totals shown in the Total column and the line count shown in the Lines column. */`. `parseSort` and `sortOrders` are unchanged.
2. `src/orders/routes.ts`, the `GET /orders` handler (lines 97-103): each row gets `lineCount: lines.get(order.id)?.length ?? 0`, next to its `totals`. Keep `listLinesOf` and `sortOrders` as they are. Do not change `/api/orders`, `/api/orders.csv` or the order page.
3. `src/orders/pages.ts`, `ordersPage`:
   - add `<th class="number">Lines</th>` after `<th>Delivery</th>` and before the Total header. No link on it (sorting by Lines is out of scope).
   - add `<td class="number">${order.lineCount}</td>` after the delivery cell and before the total cell.
   - no `customerView` condition: the column shows in both views.

Commit (one commit for Tasks 1 and 2): `Show the number of lines in the order list`. Stage the test edits from Task 1 and the source and test edits of this task together.

Run: `bash scripts/test.sh`. Expected result: passes (all Task 1 tests pass; the Total test passes with the updated `listed()` regex). Run `npm run build`. Expected result: passes.

## Task 3: Final check against the spec

No code change expected. Run:
- `bash scripts/test.sh`. Expected result: passes.
- `npm run build`. Expected result: passes.

Check each acceptance criterion of `zforge-evidence/issue-90/spec.md`:
1. Header `Lines` on the list page: Task 1 header test.
2. Count of order lines, not the quantity sum: Task 1 two-line test (quantities 2 and 5, expects 2).
3. Zero for an order with no lines: Task 1 zero test.
4. Right-aligned, `class="number"`: Task 1 header test and Task 2 cell markup.
5. The customer's list shows the column: Task 1 step 4.
6. Existing list tests pass, and the Total test is updated for the new column: Task 1 step 2, plus the full suite here.

If a check fails, fix it in the task that owns the file, then rerun `bash scripts/test.sh`.

## Out of scope (from the spec)

- The number of pieces, sorting by Lines, the CSV export, the JSON API, the order page and totals: no task touches them.
- No database change: no migration.

## Rollback

Revert the commit of Tasks 1 and 2. Nothing is stored.
