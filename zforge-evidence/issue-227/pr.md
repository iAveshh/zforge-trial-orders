# Order products by name

## Why

Customers on the phone name the product, not its code. Staff search a list sorted by code, so finding a product takes long.

## What changed

The products page and the product API now list products by name, then by code, and a search keeps that order.

- The products page lists products by name, ignoring upper and lower case.
- The product API returns the same order, with the same fields as before.
- Products with equal names, or names that differ only in case, are ordered by code.
- Other product lists, including the product picker on the new-order page, keep code order.

## How verified

- AC1: Test "lists the products by name, ignoring case, then by code" (API) and "lists the rows of the page in the same name order as the API" (page) - passed
- AC2: Test "lists the products by name, ignoring case, then by code" in test/products-search.test.ts, and the page test with the same order - passed
- AC3: Tests "keeps the name order when searching, where code order would differ" (API) and "keeps the name order on the page when searching, where code order would differ" - passed
- AC4: Test "orders products whose names differ only in case, or are equal, by code" - passed
- AC5: Test "lists the products in code order in the picker on the order page", and the price list picker and stock report tests in test/product-code-order-callers.test.ts - passed
- AC6: Test "gives one product the same fields as before" - passed

The test script and the build passed after the last change. zforge runs them again on the final code.

**Not verified:** I did not open the products page in a browser. The page order is checked by its test, not by eye.

## Risk and rollback

- Low risk: the change only alters the order of two product lists. No data or migration is involved.
- Outside clients that read `GET /api/products` and rely on code order will now get name order. The API docs are updated to say so.
- **Not checked:** no linter or formatter ran; the project's allowed commands are the test script and the build only.
- **To undo:** revert the change in `src/products/store.ts` and `src/products/routes.ts`. No data needs restoring.

## Out of scope

Other product lists, including the product picker on the new-order page, price lists and the reports. Product data, search rules and API fields do not change.
