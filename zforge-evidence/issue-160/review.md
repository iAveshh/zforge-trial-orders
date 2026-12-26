# Review: issue-160

Reviewed `git diff origin/main` for the four changed files under `src/` and `test/`.

## Spec compliance
- AC1 met: `formatListPrice` gives whole units, rounded half up, from 10000 cents. Unit boundaries and page cases cover it.
- AC2 met: below 10000 cents it returns `formatCents`. Covered by unit and page cases.
- AC3 met: the API is untouched and a test asserts `priceCents` 123450.
- AC4 met: order and invoice pages are untouched and a test asserts `1234.50` and totals from the exact price.

## Correctness and quality
- Integer arithmetic only. The threshold applies to the exact price, as the spec says.
- Product prices are validated as non-negative, so the negative case cannot reach the helper from this page.
- Only the Price column uses the helper; the Tax column keeps `formatCents`, with a test for a 100.00% rate. Search results use the same page function.
- No dead code and no unrelated source changes.

## Findings
- Resolved: the previous verify run found `bash scripts/test.sh` failing in `test/shutdown.test.ts`, caused by a change on the default branch, not by this one. After the branch was updated from the default branch, the test command and the build pass on the present code. No code change was needed here.
- Open: none.
