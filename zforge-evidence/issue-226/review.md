# Review of issue-226: cold mark on products

## Open first: migration number

The run named 027 as the next free migration number. The build committed `db/migrations/026_product_cold.sql` instead, and the spec and plan name 030. The rename to 027 was denied by the shell permission setting in this run, so it was not made.

A person must run `git mv db/migrations/026_product_cold.sql db/migrations/027_product_cold.sql`, change the three 026 references in `test/product-cold-migration.test.ts` to 027 (the describe title, `copyUpTo(26)` and the expected file name), and rerun the tests and build.

Scoped check: the commit that added 026 (368eb32) is on `origin/zforge/issue-226` only. No other branch uses 026. The tests and build pass on 026.

## Result

No blocking findings in the code. Two points are open for a person: the migration number (above), and the change is above the low tier that it ran under.

## Spec compliance

- AC1 (optional `cold`, default false): met. `readCold` in `src/products/store.ts` leaves a missing value as false; `addProduct` writes it. Test: `test/product-cold.test.ts`.
- AC2 (refuse other values): met. `null`, `"yes"` and `1` are refused with `invalid_input`. Test: `test/product-cold.test.ts`.
- AC3 (list returns `cold`): met. `cold` is in the shared `COLUMNS` list. Test: `test/product-cold.test.ts`.
- AC4 (scan returns `cold`): met by the same column list. Test: `test/product-cold.test.ts`.
- AC5 (page shows "Cold" beside cold products only): met. `src/products/routes.ts` adds " Cold" after the name, before " Low stock". Test: `test/product-cold.test.ts`.
- AC6 (existing products not cold): met. The migration uses `DEFAULT false`. Test: `test/product-cold-migration.test.ts`.
- AC7 (pickers read "Cold" on their hand scanners): not verifiable here. This repository has no scanner code. The pickers check it on their devices.

## Deviations from the approved plan

- **Migration number.** The plan and the spec say `030_product_cold.sql`. The build committed `db/migrations/026_product_cold.sql`, and its test is named for 026. The plan reserved 024 to 029 for other changes in progress, so this is a deviation from the approved plan, not a wording slip. The file was not renamed here: renaming would pick a number the plan does not give and would need a test rerun. A person must confirm the number. The `numberedFiles` rule (`afterDeploy: ask`) covers a collision after deploy.
- **`test/low-stock.test.ts` was edited.** The plan said no existing test needed changes. The edit adds `cold` to the list of keys that the products JSON contract test expects. This is the intended new field, not an unrelated change.

## Tier

The spec's own risk section says this change is above the low tier, because it adds a migration and a new public API field. The run ran under the low tier. The tier cannot be changed here. The security review was done regardless of tier.

## Correctness and quality

- `Product.cold` is a required boolean and `NewProduct.cold` is optional. Literal fixtures still compile, and the typecheck passed.
- No dead code and no unrelated changes in the code. The add form on the products page is unchanged; a product added there is not cold.

## Test and build results

- `bash scripts/test.sh && npm run build`: exit 0 in `test-result.json`. Typecheck passed; 146 files and 1959 tests passed. These results are from before this run. zforge runs them again on the final code after this run.

## Findings

Open for the human, not blocking:
1. Migration number 026 instead of the planned 030 (see above). Confirm the number.
2. Tier: the change is above low, as its spec says.
