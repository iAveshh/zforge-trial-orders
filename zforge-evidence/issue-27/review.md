# Review: returns tables and rules (issue-27)

Reviewed: `git diff main...HEAD` for `db/migrations/005_returns.sql`, `src/returns/rules.ts`, `src/returns/refund.ts`, `test/returns-rules.test.ts`, `test/returns-migration.test.ts`, against `zforge-evidence/issue-27/spec.md`.

## Spec compliance

- AC1 to AC9: each has a test in `test/returns-migration.test.ts` or `test/returns-rules.test.ts`; the code matches the rules in the spec.
- AC10 to AC12: `src/returns/refund.ts` computes `f(before + requested) - f(before)` per line and adds requests per line first; the tests cover 400 + 399 = 799 and the 1199 total.
- AC13: met, but the test is weak (see finding 1).
- AC14: `returnRefundCents` never adds `SHIPPING_CENTS`; the test covers a full-order return.
- AC15: `bash scripts/test.sh` and `npm run build` pass (227 tests, exit 0; `test-result.json`).

## Findings

1. Nit, open: the AC13 test in `test/returns-rules.test.ts` adds a `state` field with a cast. The refund function never reads `state`, so the test shows that extra fields are ignored, not that unopened and damaged returns are priced the same by the real caller. Not fixed here: the API part that passes `state` is not in this change. Left open for that part.
2. Nit, no action: `returnViolations` does not reject a negative `returnedQuantity` or a non-integer `unitPriceCents`. These come from the database's own constraints and from the caller, so they are not a rule of this part.

No correctness bug found. The refund telescopes exactly, the duplicate-line rule adds quantities before comparing, and invalid dates are refused.

The invalid-date guard in `rules.ts` (a NaN date would pass the window check silently) was added in commit e1826a3 after an earlier review. It is in the reviewed diff, and its test `refuses a return whose request or shipping time is not a valid date` passes on the final commit.

No code was changed in this stage, so no fix commits were needed.
