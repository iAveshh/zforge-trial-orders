# Review

Reviewed by reading `git diff origin/main...HEAD` against the spec (`zforge-evidence/issue-36/spec.md`), the plan and the review rules.

## Spec compliance

- AC1 (list page with links and add form): `priceListsPage` in `src/price-lists/pages.ts`; tests in `test/price-list-pages.test.ts`.
- AC2 (add list, `name_taken` shows error page): `POST /price-lists` in `src/price-lists/routes.ts` redirects 303 to `/price-lists`; tests cover the redirect and the name clash.
- AC3 (detail table, normal and list price in money, dash when absent): `priceListPage`; tests cover `formatCents` output, the dash and listing every product.
- AC4 (form sets price in money, refuses bad amounts, 404 for unknown product): `readFormPrice` converts with `parseHundredths`, refuses NaN and values above 10000000 cents, then `readWhole` checks `productId`. Tests cover `abc`, `5.901`, empty, `100000.01`, a non-numeric product id and an unknown product.
- AC5 (unknown list is 404): `getPriceList` runs `checkId` and `loadPriceList`; tests cover `999999`, `abc` and `0`.
- AC6 (customer form with select, current list selected, empty value clears): `customerPage` and `readFormPriceList`; tests in `test/customer-page.test.ts`.
- AC7 (navigation link): `src/web/layout.ts`; checked in `test/price-list-pages.test.ts`.
- AC8 (existing API and `/customers` unchanged): the `/api/...` handlers and the customers list handler are untouched in the diff; the existing test suite passes.
- AC9 (`bash scripts/test.sh` and `npm run build` pass): see `test-result.json` (exit 0) and `test-output.txt`.

## Correctness

- The price-form validation order is price first, then product id. Both paths throw `invalid` before any store call, so a refused form changes nothing.
- `parseHundredths` rejects a leading minus sign, so negative amounts are refused and the spec's 0.00 lower bound holds.
- `readFormPriceList` distinguishes a missing field (`invalid`) from an empty value (`null`), so the clear case and the malformed case are separate.
- `listPriceListNames` and the detail query use parameters or no input; no string is built into SQL.
- All values in the new pages go through the `html` template; the list name is escaped (test `escapes the name of a list`).

## Code quality

- No dead code, no unrelated changes. The diff touches only `src/price-lists`, `src/customers/routes.ts`, `src/web/layout.ts` and their tests, plus the zforge evidence folder.
- Finding: none that needs a change.

## Findings

None. No code was changed in this stage, so nothing was committed here.
