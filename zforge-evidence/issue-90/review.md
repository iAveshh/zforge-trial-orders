# Review of issue-90 (Show the number of lines in the order list)

Reviewed: `git diff main...HEAD` (src/orders/pages.ts, src/orders/routes.ts, src/orders/sort.ts, test/orders.test.ts, test/access-pages.test.ts, test/sort.test.ts).

## Spec compliance

- AC1 (header `Lines`): `src/orders/pages.ts` adds `<th class="number">Lines</th>`. Test: `test/orders.test.ts` "shows the Lines header between Delivery and Total". Met.
- AC2 (count of order_lines rows, not quantity sum): `src/orders/routes.ts` sets `lineCount: orderLines.length`. Test: "shows the number of lines, not the sum of quantities" (2 lines, quantities 2 and 5, shows 2). Met.
- AC3 (zero for no lines): `lines.get(order.id) ?? []` gives 0. Test: "shows 0 for an order with no lines". Met.
- AC4 (`class="number"`): the cell is `<td class="number">`. Met.
- AC5 (customer view shows the column): `ordersPage` is shared, and `test/access-pages.test.ts` checks the header in the customer view. Met.
- AC6 (existing tests pass, column-position tests updated): `npm`-free run via `bash scripts/test.sh` exited 0, 1301 of 1301 tests passed (test-result.json). The sort test regex in `test/orders.test.ts` was adjusted for the new column. Met.

## Correctness and quality

- `ListedOrder.lineCount` is required; `test/sort.test.ts` fixture was updated to compile. The type check passes (`tsc -p tsconfig.json` in test output).
- Only the `/orders` route builds `ListedOrder` rows, so no other caller needs the field (the type check would fail otherwise).
- Customer scoping is unchanged: `listOrders(pool, customerOf(account))` still filters the rows before `listLinesOf` is called.
- Edge cases: an order with no lines gives 0; a count above one is tested.
- No dead code, no unrelated changes in src. Changes outside src/test are evidence files only.

## Findings

No blocking findings. Nothing was fixed in this run; no commits were needed.

- Nit (not fixed, open): the sort test regex now depends on the Total cell being the last `number` cell of the row. This is documented in its comment and is acceptable.

## Verdict

Complete for human review against the spec.
