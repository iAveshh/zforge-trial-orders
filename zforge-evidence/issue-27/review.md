# Review: returns tables and rules

Reviewed the diff against `origin/main` (the change: `db/migrations/005_returns.sql`, `src/returns/rules.ts`, `src/returns/refund.ts`, `test/returns-rules.test.ts`, `test/returns-migration.test.ts`) against `spec.md` and `plan.md`.

## Spec compliance

Every acceptance criterion AC1 to AC15 has a test or a check, listed in `pr.md`. All of them pass in the workflow's test run. The rules, the refund and the migration follow the Design section: the refund is computed cumulatively per line through `lineNetCents` and `lineTaxCents`, duplicate lines are added before comparison, shipping is never added, and the migration only creates the two tables and an index.

## Findings

1. **Nit, open.** `test/returns-rules.test.ts`, the AC13 test ("gives the same refund whether the goods come back unopened or damaged"): it calls the same function twice with the same input and checks `returnRefundCents.length` (the arity). It does not prove anything about `state`. The property holds by construction, since `state` is not an input of the refund, but this test does not show it. Left open: it does not change behaviour, and the fix is a test-only change for the next build.

2. **Checked, no defect.** The rules refuse a request one millisecond after 30 days (`>` on the millisecond difference) and accept it at exactly 30 days. Pinned by the AC4 test.

3. **Checked, no defect.** The refund test for AC11 (333 cents, 2000 basis points) gives 400 + 399 = 799, which matches `lineNetCents` + `lineTaxCents` for two pieces, and differs from per-part rounding (800).

4. **Checked, no defect.** `returnRefundCents` throws when entries of one line disagree on price, tax rate or `before`, instead of choosing one. Covered by a test.

No finding was fixed in this run, so no commit was needed.
