# Review: storage place of a product

Verdict: no defect found in the code or the tests. Nothing blocks the change from human review.

## Spec compliance

- AC1 (optional place of at most 20 characters, stored): met. Tests "accepts a place and answers it", "trims the place" and "accepts a place of exactly 20 characters" are in the recorded run.
- AC2 (no place stores the empty text): met. Test "stores the empty text when no place is given".
- AC3 (every product answer shows the place): met. Test "lists the place of each product and answers it on add and on scan". All product answers use one select list (`COLUMNS` in `src/products/store.ts`), so the list, search, add and scan answers each carry `place`.
- AC4 (product list on the page and in the API ordered by place, then code): met. API: "lists by place, then by code, with the unplaced products last" and "keeps the same order in the search answer". Page: "lists the product with a place before the one without, on the page".
- AC5 (products without a place come last): met by the same ordering test.
- AC6 (a place over 20 characters refused with `invalid_input`, nothing added): met. Test "refuses a place of 21 characters with invalid_input and adds nothing".

## Correctness and quality

- The sort puts products with a place first, compares the place as bytes (`COLLATE "C"`), then sorts by code. This matches the spec's example: `A-03-2` comes before `A-10`.
- The place is passed to the database as a bound parameter. The sort clause is a fixed string chosen from a typed argument, not from user input.
- The order page and the price-list page keep the code order. The owner settled this on the pull request (`/decide d-order-pages b`), so it is not raised again. Tests in `test/product-code-order-pages.test.ts` cover it.
- The page prints the place through the same escaped template as the other fields.
- The add form has no place input, as the spec requires.
- No dead code and no unrelated changes in the diff against the default branch.
- The data rule that came in with the warehouse phone change (issue-222) is trimmed text with a length limit, which this change also uses. No clash found.

## Merge with the default branch (issue-222)

- issue-222 added `db/migrations/025_warehouse_phone.sql` and a `phone` field on warehouses. This change's migration is `026_product_place.sql`, renumbered by zforge from 024. No clash in numbers or names: `warehouses.phone` and `products.place` are separate columns.
- Both `docs/api.md` edits are present: the Warehouses section from issue-222 and the Products section from this change. Nothing was dropped, so no file was edited in this run.
- Warehouse rules, tests and pages are unchanged by this change. No layout clash found on the products page.

## Tests

- Run in this review on the present code: `bash scripts/test.sh` exited 0 (type check, the vitest suite of 149 test files and 1979 tests, then the invoice-service pytest suite, 44 passed; the script stops at the first failure). `npm run build` passed.
- The recorded run before this review had one failure in `test/shutdown.test.ts` ("ends about 5 seconds after SIGTERM with half-sent headers"). That file is not touched by this change; it passed on the retry and passed in this review.
- `review-e2e.md` (recorded earlier, not re-run here) records a request check of the running app: AC1 to AC6 pass, and 20 identical creates at once added one product.

## Callers of the product list

- `listProducts` now defaults to place order. Callers: the products page and the products API (place order, intended); the order page and the price-list page pass `'code'` (kept, as the owner decided); the seed and the reservation test look products up by code, so the order does not matter there. The product-search tests passed.

## Findings and how each was resolved

- Resolved in code: the page-order test passed even when the page ignored the storage place. Commit 17e5ae5 changed `test/products-place-page.test.ts` so that code order and place order disagree, and the test fails when the page ignores the place. Verified by the `git log` of that file.

## Open points

- Open (nit, not fixed): the test that the add form has no place input would also pass if the "Add a product" heading were missing. The form is still checked, so this does not hide a defect.
- The owner's answer `b` to the question whether the order page and the price-list page should list by place (`/decide d-order-pages b`) means keep code order. The code does that.
