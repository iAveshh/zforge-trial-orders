# Review: mark products that must stay cold

Result: the change does what the ticket asks. One problem came from the merge of the issue-222 change, and it is fixed and committed (0c2d937, pushed to the PR branch).

## Spec compliance

- AC1 (a product added without the mark is not cold; `true` and `false` are kept): covered by "stores a product added without the mark as not cold" and "keeps true and false as given".
- AC2 (any other value is refused): covered by the test that refuses `null`, a text value and a number, and checks that nothing is added.
- AC3 (the product list returns the mark): covered by "returns cold in the list and in the scan answer".
- AC4 (the barcode scan returns the mark): covered by the same test, which checks the scan answer.
- AC5 (the products page shows "Cold" beside cold products only): covered by the products page test, which also checks a product that is both cold and low on stock.
- AC6 (existing products are not cold after the migration): covered by the migration test.
- AC7 (the pickers can read "Cold" on their hand scanners): no test can show this. It is outside this repository and is checked on the pickers' scanners.

## Found and fixed in this run

- The migration test `test/product-cold-migration.test.ts` migrated only to 023, then applied everything up to 030. Issue-222 merged `db/migrations/025_warehouse_phone.sql` into main, so the run applied 025 as well and the test failed: it expected only `030_product_cold.sql`. The stored test results predate the merge, but the failure is true of the present code, so it was repaired. The test now migrates through every number below 030 first, then checks that only 030 is new. The assertion is kept.
- After the fix, `bash scripts/test.sh` passes on the present code (148 files, 1973 tests) and `npm run build` passes.

## Clashes with the issue-222 change

- Names and numbers: no shared names; this change uses 030, as its spec says.
- Docs: `docs/api.md` has both changes. The warehouse phone text (issue-222) and the products text of this change sit in their own sections.
- Data rules: the cold column defaults to false, so the rules of issue-222 (new columns with a default, existing rows unchanged) still hold.

## Correctness

- The migration adds a column that cannot be empty and defaults to false, so existing and new rows without a value are not cold.
- The insert in the add-product code writes the mark. The shared column list returns it in the list, scan and add answers.
- Any value other than `true` or `false` is refused with `invalid_input` before anything is saved.
- The page puts "Cold" after the name and before "Low stock". A product that is both shows both.

## Code quality

- No dead code and no unrelated changes in the source files.
- The existing test that lists the product fields (`test/low-stock.test.ts`) was updated for the new field.
- The API documentation gets the new field and the sentences on what it means.

## Open for a person

- The risk tier: the spec says the change is above the low tier, because it adds a database migration and a public API field. The tier comes from zforge's classifier, so the human reviewer should check it.
