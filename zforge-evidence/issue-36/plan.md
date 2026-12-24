# Plan: customer prices web page (issue-36)

Tier: medium. Tasks: 7. Test command: `bash scripts/test.sh`. Build command: `npm run build`.
Each task starts with a failing test, runs the test command (expected: the new test fails for the stated reason), implements, then runs the test command again (expected: passes). Every task leaves the tree green when finished.

## Acceptance criteria map

- AC 1 (list page, add form): tasks 2, 4
- AC 2 (name_taken, redirect): task 4
- AC 3 (list page table, money, dash): task 3
- AC 4 (price form, parse and range, unknown product 404): task 5
- AC 5 (unknown list 404): tasks 3, 5
- AC 6 (customer form, select, clear): task 6
- AC 7 (navigation link): task 2
- AC 8 (API and /customers unchanged): task 7 (full suite)
- AC 9 (test and build pass): task 7

## Task 1: store helpers

Files: `src/price-lists/store.ts`, `test/price-lists-store.test.ts`.

- Test first: add cases to `test/price-lists-store.test.ts` for `getPriceList(pool, id)` (returns the list with prices; throws not_found for an unknown id and for an id outside 1..MAX_ID) and `listPriceListNames(pool)` (returns id and name of every list, oldest first).
- Run: `bash scripts/test.sh`. Expected: the new cases fail with "getPriceList is not a function" or the import error.
- Implement: export `getPriceList` as a thin wrapper that calls `checkId(id, 'Price list')` then `loadPriceList(pool, id)`. Add `listPriceListNames` as `SELECT id, name FROM price_lists ORDER BY id`. Do not change `setPrice`, `addPriceList`, `listPriceLists` or `readPrice`.
- Run: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Add price list lookup helpers for the pages`.

## Task 2: list page and navigation link

Files: `src/price-lists/pages.ts` (new), `src/price-lists/routes.ts`, `src/web/layout.ts`, `test/price-list-pages.test.ts` (new).

- Test first (new file, using `startApp` from `test/helpers/app.ts`): `GET /price-lists` answers 200 with `text/html`; it lists each list name as a link `href="/price-lists/<id>"`; it contains a form posting to `/price-lists`; a list name containing `<b>` is shown as `&lt;b&gt;`; the page contains `href="/price-lists"` in the navigation; `GET /customers` also contains `href="/price-lists"` (the link comes from the shared `layout`, so every page has it, AC 7).
- Run: `bash scripts/test.sh`. Expected: fails with 404 for `/price-lists`.
- Implement: `pages.ts` exports `priceListsPage(lists: PriceList[]): Html`, built with `html` and `layout('Price lists', ...)`, like `customersPage` in `src/customers/routes.ts`. Add the GET route `/price-lists` to `priceListRoutes` with `page: priceListsPage(await listPriceLists(pool))`. Add a "Price lists" link to `/price-lists` between Products and Customers in `src/web/layout.ts`.
- Run: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Add the price list page and its navigation link`.

## Task 3: price list detail page

Files: `src/price-lists/pages.ts`, `src/price-lists/routes.ts`, `test/price-list-pages.test.ts`.

- Test first: `GET /price-lists/:id` answers 200 with a table; for a product with a list price of 590 the page shows `5.90` in the list column next to the normal price (for example the widget's `products.price_cents`, formatted with `formatCents`); a product with no list price shows a dash; a list name with `<` is escaped; `GET /price-lists/999999` answers 404 and `GET /price-lists/abc` answers 404 (not 500).
- Run: `bash scripts/test.sh`. Expected: fails with 404 for the detail path.
- Implement: `pages.ts` exports `priceListPage(list: PriceList, products: Product[]): Html`, showing code, name, normal price (`formatCents(price_cents)`) and list price (`formatCents`, or `-`). Products come from `listProducts` in `src/products/store.ts`. The route `GET /price-lists/:id` calls `getPriceList(pool, id)` and `listProducts(pool)` and returns `page`.
- Run: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Show the prices of one price list in money`.

## Task 4: add a price list by form

Files: `src/price-lists/routes.ts`, `test/price-list-pages.test.ts`.

- Test first: `POST /price-lists` with `name=Trade Form` answers 303 with `Location: /price-lists` and the list exists afterwards; posting the name ` trade form ` again answers an error page containing "Another price list already has the name." and adds nothing; a blank name shows an error page and adds nothing; the origin check still refuses a foreign origin (403).
- Run: `bash scripts/test.sh`. Expected: fails (no form route; 404 or 405).
- Implement: add `POST /price-lists` route with `handle: async ({ pool, fields }) => { await addPriceList(pool, readPriceListName(fields)); return { redirect: '/price-lists' }; }`. Errors use the existing `errorPage` path. Check how `redirect` is answered in `src/customers/routes.ts` (`POST /customers` returns `{ redirect: '/customers' }`); the router answers 303 for that kind of response, so reuse it and confirm the status in the test.
- Run: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Add a price list from the browser form`.

## Task 5: set a price by form

Files: `src/price-lists/routes.ts`, `src/price-lists/pages.ts` (form on the detail page), `test/price-list-pages.test.ts`.

- Test first:
  - `POST /price-lists/:id/prices` with `productId=<id>&price=5.90` answers 303 to `/price-lists/<id>`, and the stored price is 590.
  - Test the "all products" rule: the detail page lists every product, not only those with a list price.
  - Each refused amount (`abc`, `5.901`, `100000.01`, empty) shows an error page with the money message ("Price must be an amount such as 5.90" or "Price must be at most 100000.00") and changes nothing.
  - A non-numeric `productId` (`abc`) shows an error page and changes nothing.
  - An unknown product (`productId=999999`) answers 404 and changes nothing.
  - An unknown list answers 404.
  - The detail page contains a select with product ids as values and an input `inputmode="decimal"` with placeholder `5.90`.
- Run: `bash scripts/test.sh`. Expected: fails (no form route).
- Implement: in `routes.ts`, the route `POST /price-lists/:id/prices` reads `productId` with `formWhole` then `readWhole(..., { min: 1, max: MAX_ID })`. For `price`, read the field as text; convert with `parseHundredths` from `src/shared/text.ts`. If the result is NaN, throw `invalid('Price must be an amount such as 5.90')` first (before any `readWhole` call, which would answer a different message). Then, if the cents value is above 10_000_000 or below 0, throw `invalid('Price must be at most 100000.00')` explicitly (`readWhole` takes no message argument). Call `setPrice(pool, id, { productId, priceCents })` and return `{ redirect: '/price-lists/<id>' }`. Do not change `readPrice` or the `/api/...` route. Add the form to the detail page.
- Run: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Set a list price in money from the browser form`.

## Task 6: choose a customer's price list on the customer page

Files: `src/customers/routes.ts`, `test/customer-page.test.ts`.

- Test first:
  - `GET /customers/:id` contains a select with `name="priceListId"`, an option with value empty labelled "No price list", and one option per list (`listPriceListNames`).
  - The option for the customer's current list has `selected`; "No price list" has `selected` when the customer has none.
  - `POST /customers/:id/price-list` with `priceListId=<id>` answers 303 to `/customers/<id>` and the customer's list is set; with `priceListId=` (empty) it clears the list (`priceListId` is null).
  - `POST /customers/999999/price-list` answers 404.
  - `POST /customers/:id/price-list` with `priceListId=abc` answers an error page and changes nothing.
  - `GET /customers` is unchanged (no "Price list" column).
- Run: `bash scripts/test.sh`. Expected: fails (no form, no route).
- Implement: in `customerRoutes`, add `POST /customers/:id/price-list`: map `''` (after trim) to `null`, otherwise `formWhole` then `readWhole(..., { min: 1, max: MAX_ID })`; call `setCustomerPriceList(pool, id, value)`; return `{ redirect: '/customers/<id>' }`. In `customerPage`, add the form with the select, fetching lists with `listPriceListNames` in the `GET /customers/:id` handler (add it to the existing `Promise.all`). Leave `readPriceListId` and `POST /api/customers/:id/price-list` unchanged. Do not touch `customersPage`.
- Run: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Choose the price list of a customer on the customer page`.

## Task 7: final checks (verification only)

Files: none changed unless a check fails. No test-first step and no commit: this task only runs the existing checks. If one fails, fix the cause in the task that owns it and rerun.

- Run: `bash scripts/test.sh`. Expected: the whole suite passes, including the existing `/api/price-lists` and `/api/customers/:id/price-list` tests (AC 8).
- Run: `npm run build`. Expected: passes (AC 9).

## Notes

- The change adds no dependency, no migration and no change to `docs/api.md`, the API routes, the validation or the error codes.
- Form posts pass through the existing origin check and body reader. Errors reach the browser through the existing `errorPage` path.
- Values are escaped by the `html` template; no `unsafe` insertion.
- No production code is written in the planning stage; this plan only lists the tasks.
