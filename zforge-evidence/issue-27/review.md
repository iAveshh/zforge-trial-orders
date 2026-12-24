# Review: returns tables and rules

Reviewed the diff against `origin/main` (`db/migrations/005_returns.sql`, `src/returns/rules.ts`, `src/returns/refund.ts`, `test/returns-rules.test.ts`, `test/returns-migration.test.ts`) against `spec.md` and `plan.md`.

## Spec compliance

Every acceptance criterion AC1 to AC15 has a test or a check, listed in `pr.md`. The rules check the order status, the shipment time window (inclusive at 30 days, UTC), order membership, and the duplicate-line sum against the ordered quantity. The refund is computed cumulatively per line through `lineNetCents` and `lineTaxCents`, shipping is never added, and the migration only creates the two tables and an index.

## Findings

1. **Nit, open.** `test/returns-rules.test.ts`, the AC13 test ("gives the same refund whether the goods come back unopened or damaged (AC13)"): it passes a `state` field to `returnRefundCents` through a type cast. The refund function takes no state input, so the property holds by construction, but the test only shows that an extra field is ignored. It does not change behaviour. Left open for a later test-only change.

2. **Checked, no defect.** `returnViolations` refuses a request one millisecond after 30 days (`>` on the millisecond difference) and accepts it at exactly 30 days. Pinned by the AC4 test.

3. **Checked, no defect.** The AC11 case (333 cents, 2000 basis points) gives 400 + 399 = 799, which matches `lineNetCents` + `lineTaxCents` for two pieces, and differs from per-part rounding (800).

4. **Checked, no defect.** `returnRefundCents` throws when entries of one line disagree on price, tax rate or `before`, instead of choosing one. Covered by a test.

5. **Checked, no defect.** A line named twice in one request is summed before the ordered-quantity check (AC8), and an unknown or foreign order line is refused rather than skipped.

No finding was fixed in this run, so no commit was needed.
