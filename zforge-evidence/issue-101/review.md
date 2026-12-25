# Review of issue-101 (move order totals to src/pricing/totals.ts)

Diff reviewed: `git diff origin/main...HEAD` on branch zforge/issue-101 (source, tests and moved imports; evidence folder excluded).

## Spec compliance

- AC1 (exports): `src/pricing/totals.ts` exports `lineNetCents`, `lineTaxCents`, `orderTotals`, `PricedLine`, `Totals`. `src/pricing/price.ts` exports only `SHIPPING_CENTS`. Met.
- AC2 (same results): the function bodies in `totals.ts` are identical to the removed ones in `price.ts`; the shared cases in `test-data/pricing-cases.json` are run from `test/totals.test.ts`. Met.
- AC3 (imports): grep finds no import of a moved name from `pricing/price.js`; the only `price.js` imports are `SHIPPING_CENTS` in `src/invoices/store.ts` and `test/price.test.ts`. The one other match is a comment in `test/orders.test.ts`. Met.
- AC4 (tests): `test-result.json` shows `bash scripts/test.sh && npm run build` exit 0; `test-output.txt` shows 85 files and 1295 tests passed, including `test/totals.test.ts` (10 tests) and `test/price.test.ts`. No test removed. The two tests removed from `price.test.ts` (one line, and the shared cases) reappear unchanged in `totals.test.ts`. Met.
- AC5 (build): `npm run build` exit 0 in `test-result.json`. Met.
- AC6 (no visible change): no expected value in the existing tests changed; the diff touches only import lines in the listed modules and test files. Tests of orders CSV, orders, returns and refund pass. Met.

## Correctness

- No behaviour change: the moved code is verbatim, including rounding (BigInt half-up per line) and summation order.
- No import cycle: `price.ts` imports nothing; `totals.ts` imports `SHIPPING_CENTS` from `price.ts`.
- Dead code: none introduced. The `price.ts` header comment moved with the money code to `totals.ts`, as the plan says.
- Unrelated changes: none. `package.json`, workflows, `zforge.yaml` and `.claude/**` are not in the diff.

## Code quality

- Imports keep the `.js` suffix used across the repo.
- `test/price.test.ts` keeps its one remaining test (SHIPPING_CENTS) and its shared-data check.

## Findings

None. Nothing was fixed in this stage, so no commit was made for review.

## Open

None.
