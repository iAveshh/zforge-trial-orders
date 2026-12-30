# Review: storage place of a product

Verdict: no defect in the code or the tests. One point is open for a person before merge: the new database change may use a number that the default branch already has.

## Spec compliance

- AC1 (optional place of at most 20 characters, stored): met. Tests "accepts a place and answers it", "trims the place" and "accepts a place of exactly 20 characters" pass.
- AC2 (no place stores the empty text): met. Test "stores the empty text when no place is given" passes.
- AC3 (every product answer shows the place): met. Test "lists the place of each product and answers it on add and on scan" passes.
- AC4 (page and API ordered by place, then code): met. API order: "lists by place, then by code, with the unplaced products last" and "keeps the same order in the search answer". Page order: "lists the product with a place before the one without, on the page".
- AC5 (products without a place come last): met by the same ordering test.
- AC6 (a place over 20 characters is refused with `invalid_input`, nothing is added): met. Test "refuses a place of 21 characters with invalid_input and adds nothing" passes.

## Correctness and quality

- The sort is: products with a place first, then the place compared as bytes, then the code. This matches the spec.
- The place is passed to the database as a bound value. The sort clause is a fixed text, not user input.
- The order page and the price-list page keep code order. This follows the owner's answer `b` to the question "should these two pages also list products by storage place?", which means keep code order.
- Every product answer (list, search, scan and add) uses the same select, so each has `place`.
- The page prints the place through the same escaped template as the other fields.
- No dead code and no unrelated changes.

## Tests on the current code

- `bash scripts/test.sh` passed in this run: 147 test files, 1965 tests, no failure shown. This includes the order-page tests in `test/product-code-order-pages.test.ts`.
- `npm run build` passed in this run.
- The saved test output from before this run covers 1962 tests and does not list the order-page file. zforge runs the tests again on the final code after this run.

## Open points

- **Database change number (for a person to decide before merge).** The file is numbered 024, as the approved spec says. This run's note gives 031 as the next free number, so 024 may already be used on the default branch. The numbered-files rule in `zforge.yaml` asks a person after deploy, and the spec says zforge renumbers the file if another change takes 024 first. This does not block verify.
- Nit: the test that the add form has no place input would also pass if the "Add a product" heading were missing. The form is still checked, so this does not hide a defect.

## Findings resolved in code

- The page-order test passed even when the page ignored the place. Commit 17e5ae5 changed `test/products-place-page.test.ts` so that it fails in that case: its codes are set so that code order and place order disagree.
