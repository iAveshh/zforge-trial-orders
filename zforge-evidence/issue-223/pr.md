# Keep the storage place of a product

## Why

Pickers do not know which shelf a product lies on. The product list should follow the order of the walk through the store.

## What changed

Products can now carry a storage place, and the product list follows the walk through the store.

- A product can be given a place of up to 20 characters when it is added. Without one, it has no place.
- Every product answer includes its place, and the API document describes the field and the order.
- The product list is in place order, then by code, with products that have no place at the end.
- The products page has a Place column after Name. The add form has no place field.
- The order page and the price-list page keep the code order, as before, so their product lists do not change.

## How verified

- AC1: Test "accepts a place and answers it" - passed
- AC2: Test "stores the empty text when no place is given" - passed
- AC3: Test "lists the place of each product and answers it on add and on scan" - passed
- AC4: Test "lists by place, then by code, with the unplaced products last" in product-place.test.ts, and Test "lists the product with a place before the one without, on the page" in products-place-page.test.ts - passed
- AC5: Test "lists by place, then by code, with the unplaced products last" in product-place.test.ts - passed
- AC6: Test "refuses a place of 21 characters with invalid_input and adds nothing" - passed
- Code order kept on the order and price-list pages: Tests in product-code-order-pages.test.ts - passed

The full test suite and the build passed on the final code of this branch. zforge runs both again after this run.

Not verified: no one has looked at the products page in a browser. The page tests check the column, the text in each row, the order of the rows and that the add form has no place field. The signed-in check of the running app did not run, so none of the six criteria was checked live; each is covered by its passing test instead.

## Risk and rollback

- The change adds one column to the products table. The migration only adds it, so no data is lost.
- Products that already exist get no place and keep their order by code.
- The database change is numbered 024, as the approved spec says. The default branch may already use that number. Before merge, a person must check it; zforge's numbering rule for this folder asks a person after deploy.
- **Not checked:** the products page in a browser, and the signed-in check of the running app (0 of 6 criteria checked live).
- **To undo:** revert the change and drop the `place` column with a new migration. Only the place text is lost.

## Out of scope

- An input field for the place on the products page.
- Changing the place of a product that already exists. The API has no route for it, and this change adds none.
- Checking that a place exists in a warehouse or on a map.
