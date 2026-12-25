# Review of issue-92 (mark overdue orders in the order list), against main

Scope reviewed: `git diff main...HEAD -- src` (src/orders/pages.ts, src/orders/routes.ts) and `test/order-overdue.test.ts`, against the spec in zforge-evidence/issue-92/spec.md.

## Spec compliance

- AC1 (placed, delivery date before today, shows `Overdue`): met. `isOverdue` in src/orders/pages.ts and the Status cell change; test "marks a placed order whose delivery date is in the past".
- AC2 (not overdue on or after today): met. String comparison `deliveryDate < today`; tests for the delivery date itself and for a future date.
- AC3 to AC5 (draft, shipped, cancelled never marked): met. `status === 'placed'` is required; one test per status.
- AC6 (staff and customer lists match): met. Same `ordersPage` renders both; test compares both rows.
- AC7 (order page, customer-detail table, CSV unchanged): met. Test asserts no `Overdue` text on those pages. The diff touches only src/orders/pages.ts and src/orders/routes.ts.
- AC8 (existing tests pass, build succeeds): met. test-result.json: exit 0; test-output.txt: 98 files, 1409 tests passed; `npm run build` exit 0.

## Correctness

- `false` from the `&&` expression renders as empty, so non-overdue rows do not gain text.
- The `today` argument is passed from the route (src/orders/routes.ts) as the UTC date, the same form the `day` helper produces. `ordersPage` keeps a default of `day(new Date())` for other callers.
- Comparison of YYYY-MM-DD texts is correct because the DATE column maps to text (per spec; the change relies on that and does not alter it).
- No dead code and no unrelated changes in the source diff.

## Findings

No findings. The earlier open nit (the spec's Design section names routes.ts as the caller passing `today`, while the route did not pass it) no longer applies: the current diff passes `today` from routes.ts as the spec describes.
