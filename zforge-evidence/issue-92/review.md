# Review of issue-92 (overdue mark in the order list)

Reviewed: `git diff origin/main...HEAD` (src/orders/pages.ts, src/orders/routes.ts, test/order-overdue.test.ts). `/code-review` and `/simplify` were not run; the diff was read directly.

## Spec compliance

- AC1 (placed, delivery date before today shows Overdue): met. `isOverdue` in `src/orders/pages.ts` and the Status cell render `placed Overdue`. Test: `test/order-overdue.test.ts`, "marks a placed order whose delivery date is in the past".
- AC2 (delivery date equal to or after today is not marked): met. `deliveryDate < today` is strict. Tests: "is not overdue on the delivery date itself", "is not overdue when the delivery date is after today", "does not mark a placed order whose delivery date is in the future".
- AC3 (drafts never marked): met. `status === 'placed'` check. Test: "does not mark a draft, even with a past delivery date".
- AC4 (shipped never marked): met. Test: "does not mark a shipped order, even with a past delivery date".
- AC5 (cancelled never marked): met. Test: "does not mark a cancelled order, even with a past delivery date".
- AC6 (staff and customer lists show the same mark): met. `ordersPage` is shared by both views; the test "shows the mark to a customer on its own list, and the staff row for the same order matches" checks both.
- AC7 (order page, customer-detail table and CSV unchanged): met. The diff touches neither file. Test: "keeps the mark out of the order page, the customer-detail table and the CSV".
- AC8 (existing tests pass, build succeeds): met. `bash scripts/test.sh` exited 0 (85 files, 1309 tests passed) and `npm run build` exited 0; see `test-result.json`.

## Correctness

- `today` is computed in `src/orders/routes.ts` with `new Date().toISOString().slice(0, 10)`, the same UTC form as the `day` helper. The comparison is a string comparison of YYYY-MM-DD values, as the plan says; `src/db/pool.ts` maps DATE to text, so this holds.
- `ordersPage` has one caller (`src/orders/routes.ts:102`); the grep found no other call sites in `src` or `test`.
- The null delivery date is handled (`deliveryDate !== null`).

## Code quality

- No dead code, no unrelated changes. The diff is 15 lines in `pages.ts` and one line in `routes.ts`, plus the test file.
- The status cell is escaped by the `html` template as before; `isOverdue` returns a boolean, so no user text is added.

## Findings

None. Nothing was fixed in this stage, and no finding is open.
