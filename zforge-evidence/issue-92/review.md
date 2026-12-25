# Review of issue-92 (mark overdue orders in the order list), against main

Scope reviewed: `git diff main...HEAD` (src/orders/pages.ts, test/order-overdue.test.ts) and the spec in zforge-evidence/issue-92/spec.md.

## Spec compliance

- AC1 (placed, delivery date before today, shows `Overdue`): met. `isOverdue` in src/orders/pages.ts and the Status cell change; test "marks a placed order whose delivery date is in the past".
- AC2 (not overdue on or after today): met. String comparison `deliveryDate < today`; tests for the delivery date itself and for a future date.
- AC3 to AC5 (draft, shipped, cancelled never marked): met. `status === 'placed'` is required; one test per status.
- AC6 (staff and customer lists match): met. Same `ordersPage` renders both; test compares both rows.
- AC7 (order page, customer-detail table, CSV unchanged): met. Test asserts no `Overdue` text on those pages. Diff confirms no change to those files.
- AC8 (existing tests pass, build succeeds): met. test-result.json: exit 0; test-output.txt: 85 files, 1309 tests passed; `npm run build` exit 0.

## Correctness

- `false` from the `&&` expression renders as empty (src/web/html.ts:11), so non-overdue rows do not gain text.
- Comparison of YYYY-MM-DD texts is correct because the DATE column maps to text (per spec; the change relies on that and does not alter it).
- No dead code and no unrelated changes in the source diff.

## Findings

1. nit (open, not fixed): the spec's Design section says `src/orders/routes.ts:102` passes `today`. The diff does not change routes.ts; `ordersPage` takes `today` as an optional argument defaulting to `day(new Date())`, which gives the same result. No behaviour difference, and no acceptance criterion depends on the route passing it. Left open. The pull request text describes the actual behaviour.

No other findings.
