# Review

Verdict: no open findings in the code.

## Findings and how they were resolved

- Finding (fixed, commit a060dcd): AC3 had a search-order test for the API only. The products page with a search had no test, though the spec names the page. Resolved by adding the test "keeps the name order on the page when searching, where code order would differ" in `test/products-search.test.ts`.
- Gap (closed, commit 55262b3, after the AI review cycle): AC5 had no test that the other lists keep code order. Added `test/product-code-order-callers.test.ts`, which checks the order on the order page picker, a price list page and the stock report.
- Open: none in the code.
- The AI-review question on the order-page picker (should it sort by name?) was answered "a" by a person: keep code order, as AC5 says.
- No client script in `src` fetches `GET /api/products`, so no other consumer changes its order.

## Spec compliance

- AC1 (products page sorted by name, then code): met. `listProducts(..., 'name')` on the page route, and the page test checks the row order.
- AC2 (API in the same order as the page): met. `GET /api/products` passes `'name'`; the API test checks the order.
- AC3 (search keeps the name order): met on the API and on the page. Two tests search `o` and check that Coating (PCT-1) comes before BOLT-M6, where code order would put BOLT-M6 first.
- AC4 (equal names or names that differ only in case ordered by code): met. Store test with `alpha`/`ALPHA` and two `Same name` products.
- AC5 (other lists keep code order): met. The callers test checks the order on the order page picker, a price list page and the stock report. Code reading agrees: the default sort stays `code`.
- AC6 (same API fields): met. A test lists the expected keys of one product.

## Correctness

- The sort text is one of two fixed strings. The search stays a bound parameter.
- Code is unique, so every order is complete.
- Only `src/products/store.ts`, `src/products/routes.ts`, `docs/api.md` and the tests changed. No migration, no data change, no change to protected files.

## Code quality

- No dead code and no unrelated changes in the diff.
- The change is small: a few lines in two source files, as the spec said.

## Not checked by this review

- The lint and formatting rules were not run: the project's allowed commands are the test script and the build only.
