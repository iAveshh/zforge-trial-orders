# Review: storage place of a product

Verdict: no defect in the code or the tests. One point is open and needs a decision before merge: the new migration may use a number that the default branch already has.

## Spec compliance

- AC1 (optional place of at most 20 characters, stored): met. Tests "accepts a place and answers it", "trims the place" and "accepts a place of exactly 20 characters" pass.
- AC2 (no place stores the empty text): met. Test "stores the empty text when no place is given" passes.
- AC3 (every product answer shows the place): met. Test "lists the place of each product and answers it on add and on scan" passes.
- AC4 (page and API ordered by place, then code): met. The API order is tested in "lists by place, then by code, with the unplaced products last" and "keeps the same order in the search answer". The page order is tested in "lists the product with a place before the one without, on the page".
- AC5 (products without a place come last): met by the same ordering test.
- AC6 (a place over 20 characters is refused with `invalid_input`, nothing is added): met. Test "refuses a place of 21 characters with invalid_input and adds nothing" passes.

## Correctness and quality

- The order is: has a place first, then the place compared as bytes, then the code. This matches the spec.
- The place goes into SQL as a bound parameter. The sort text is a constant, not user input.
- `NewProduct.place` is optional and `Product.place` is required. Existing callers compile unchanged.
- Every product answer (the list, the search, the scan and the add) reads the same `COLUMNS` select, so each has `place`. The stock report in `src/reports/store.ts` is a stock table with its own row shape, not product JSON, so it needs no `place`.
- The page prints the place through the same escaped HTML template as the other fields.
- No dead code and no unrelated changes. `test/low-stock.test.ts` gets `place` added to its expected field list, which is the contract change AC3 asks for.

## Open points (not defects in the change)

- Migration number (open; a person must act before merge). The run asked for the new migration to be numbered 026, the next free number. The file is 024, as the approved spec says. Renaming it to 026 was refused in this run, so it was not renamed. The branch appears to be behind the default branch. The run reports 026 as the next free number, but I could not verify whether 024 or 025 is taken on the default branch. The spec says zforge renumbers this file if another change takes 024 first, so the pipeline has a path for this. Before merge, either rebase onto the default branch and renumber to 026, or accept the spec's renumber clause.
- The low-stock product test now expects the `place` field, as AC3 requires.
- Note for the approver: `listProducts` also feeds the order page (`src/orders/routes.ts`) and the price-list page (`src/price-lists/routes.ts`). Both lists are now in place order, which is a visible change. No test checks the order on those two pages.
- The page test that checks the add form has no place input would also pass if the "Add a product" heading were missing. It is weak but does not hide a defect: the form exists and has no place input. Nit.

## Findings resolved in code

- The page order had no test. Fixed: a page-order test was added to `test/products-place-page.test.ts` and committed and pushed to the PR branch (17e5ae5). Its codes are set so that code order and place order disagree, so the test fails if the page ignores the place. The full test suite (1962 tests) and the build passed on that code.
