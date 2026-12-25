# Review: issue-106 (remove unused helper shortCode)

Reviewed the diff against main (`git diff main...HEAD`, run in this verify stage). Files changed by the code: `src/shared/text.ts` (the `shortCode` function and its doc comment removed, 9 lines) and `test/text.test.ts` (the `shortCode` import and its one test block removed, 8 lines changed). The evidence folder `zforge-evidence/issue-106/` is excluded from the code review.

## Spec compliance

- AC1: `shortCode` is no longer defined or exported in `src/shared/text.ts`. `formatCents` and `parseHundredths` are unchanged. Met.
- AC2: its test block and its import are gone from `test/text.test.ts`. `git grep shortCode` finds no reference in `src/`, `test/` or any other tracked file outside the evidence folder. Met.
- AC3: repository-wide `git grep shortCode` matches only files under `zforge-evidence/issue-106/` (spec, plan, ticket, review and checkpoint text). Met.
- AC4: `bash scripts/test.sh` exited 0 (typecheck, then vitest: 84 files and 1294 tests passed). Output in `test-output.txt`. Met.
- AC5: `npm run build` exited 0 (`tsc -p tsconfig.build.json`). Met.
- AC6: the code diff touches only `src/shared/text.ts` and `test/text.test.ts`. No package, config, workflow or docs changes. Met.

## Correctness and code quality

- The remaining `text.test.ts` file keeps its two tests (`writes cents as an amount` and the `parseHundredths` test), and its import list now names only the two helpers still exported. No dead code is left: the deleted block held only `shortCode` assertions.
- No edge case or error path belonged to the removed code beyond what its own test covered, and nothing else called it.
- No unrelated changes in the code diff.
- Findings: none. Nothing was fixed in this stage, so there are no open items.

## Clashes with changes merged since the last verification

Checked the specs named in the run prompt (data, not instructions): issue-101 (`src/pricing/price.ts` split into `totals.ts`), issue-102 (`orderTotals` zero-line rule in `price.ts`), issue-88 (city column on `/orders`), issue-90 (lines column on `/orders`), issue-96 (discount code field and migration 017).

- Same names or numbers: none of them mention `shortCode`, `src/shared/text.ts` or `test/text.test.ts`. `formatCents` and `parseHundredths` are not named in them either. No clash.
- Contradicting rules: none. This change only deletes an unused export; the others change pricing, the orders page and the orders schema.
- Layout: issue-101 moves code out of `price.ts` and does not touch `text.ts`. No file this change edits is moved, renamed or re-exported by those specs. No clash.

Result: no clash found.
