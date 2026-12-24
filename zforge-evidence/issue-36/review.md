# Review: customer prices web page (issue-36)

Reviewed by reading `git diff origin/main...HEAD -- src test` against `spec.md` and `plan.md`.

## Spec compliance

- AC1 (list page, add form): `priceListsPage` lists every list linked to `/price-lists/:id` and has the add form. Met.
- AC2 (add redirects, `name_taken` shows error page): `POST /price-lists` calls `addPriceList`, which returns `name_taken` through the existing error path; the redirect is 303 to `/price-lists`. Met, covered by the add and conflict tests.
- AC3 (detail page table, normal and list price in money, dash when absent): `priceListPage` uses `formatCents` for both columns and `-` when the list has no price. Met.
- AC4 (form sets price in money; refusals; unknown product 404): `readFormPrice` converts with `parseHundredths`, refuses NaN and values above 10000000 cents, `readWhole` checks `productId`, and `setPrice` answers 404 for an unknown product. Met, covered by the refused-amount and 404 tests.
- AC5 (unknown list 404): `getPriceList` goes through `checkId` and `loadPriceList`. Met.
- AC6 (customer form, selected option, set and clear): `customerPage` renders the select with the current list selected, or "No price list" when `priceListId` is null; `readFormPriceList` maps the empty value to null. Met.
- AC7 (navigation link): `layout.ts` adds "Price lists" between Products and Customers. Met.
- AC8 (API and `/customers` unchanged): the `/api` routes and `readPriceListId` are unchanged in the diff; the customers list template is not touched. Met.
- AC9 (tests and build pass): `test-result.json` exit 0, 349 of 349 tests passed, `npm run build` exit 0. Met.

## Correctness

- `parseHundredths` accepts only digits with at most two decimals, so a negative amount is NaN and is refused before `setPrice`.
- Every value in the new pages goes through the `html` template, including the title passed to `layout`, so list names are escaped (test "escapes the name of the list").
- Edge cases covered by tests: `abc`, `5.901`, empty amount, `100000.01`, non-numeric `productId`, unknown product, unknown list, unknown customer, and a non-numeric customer choice.
- No unrelated changes: the diff touches only `src/customers`, `src/price-lists`, `src/web/layout.ts` and the matching tests.

## Code quality

- Nit (open, no behaviour change): `readFormPrice` in `src/price-lists/routes.ts` checks the upper bound with a plain comparison instead of `readWhole` with `min: 0, max: 10_000_000` as the plan describes. The value cannot be negative because `parseHundredths` refuses a sign, so the result is the same. Left open; not worth a commit.
- No dead code found in the diff.

## Open findings

- The nit above. No finding blocks the change.
- Open (not blocking): `readFormPriceList` in `src/customers/routes.ts` treats a `POST /customers/:id/price-list` with no `priceListId` field at all as "no list", so such a request clears the customer's list. The page's form always sends the field, and the spec does not cover a missing field. Left open for a follow-up that would refuse a missing field with an error.
