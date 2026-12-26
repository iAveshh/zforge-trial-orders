# Review: issue-179

Reviewed by reading the diff of `src/` and `test/` against `origin/main`: `src/orders/pages.ts` and the new `test/order-page-placed.test.ts`.

## Spec compliance
- AC1 (placed order shows Placed with its UTC date, Created kept): met, tested.
- AC2 (shipped order): met, tested.
- AC3 (draft has no Placed entry): met, tested.
- AC4 (cancelled as a draft or after placing has no entry): met, both cases tested; the second test confirms `placed_at` is set.
- AC5 (customer view shows the same entry): met, tested with a customer session and the admin session.

## Correctness and quality
- The entry is shown only for status placed or shipped with `placedAt` set. It sits outside every staff condition, directly after Created.
- The date uses the existing `day` helper, as Created does.
- A placed or shipped order with no stored placing time shows no entry, as the spec design says. This branch has no test of its own; no acceptance criterion asks for one.
- The tests put the two times on different days, late in the UTC day, so printing the wrong date fails.
- No dead code, no unrelated source changes, no merged changes of other tickets were named for this run.

## Findings
No findings to fix. No open items.
