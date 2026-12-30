# Plan: the storage place of a product (issue-223)

Tier: low. Six tasks. Each task leaves the tree green. Commands are the project's test command (`bash scripts/test.sh`) and build command (`npm run build`).

## Tasks

### Task 1: A product can be given a storage place when it is added

Covers acceptance criteria 1, 2 and 6.

- Files: `db/migrations/024_product_place.sql` (new), `src/products/store.ts`, `test/product-place.test.ts` (new).
- Test first: in `test/product-place.test.ts`, add a product with `place: 'A-03-2'` and expect status 201 and `place` `'A-03-2'`. Add a product without `place` and expect `''`. Add one with a 21-character place and expect status 400, error code `invalid_input`, and the product list unchanged. Add one with a 20-character place and expect 201.
- Command: `bash scripts/test.sh`. Expected before the change: the new tests fail. Expected after: passes.
- Implementation:
  1. Add the migration `024_product_place.sql`: a text column `place` on `products`, not null, default `''`.
  2. In `store.ts`, add `place?: string` to `NewProduct` and `place: string` to `Product`. Read it with `readText(fields, 'place', 'Place', { max: 20, optional: true })` in `readProduct`. Missing values become `''`.
  3. In `addProduct`, insert `place` with the other columns, using `''` when missing.
- Commit message: `Add a storage place to products when they are added`

### Task 2: Every product answer shows its storage place

Covers acceptance criterion 3.

- Files: `src/products/store.ts`, `test/product-place.test.ts`.
- Test first: add a test that `GET /api/products` returns `place` for each product, and that the answer of `POST /api/products` contains the same `place`. Also check that a product found by barcode (`POST /api/products/scan`) carries `place`.
- Command: `bash scripts/test.sh`. Expected before: fails. Expected after: passes.
- Implementation: add `place` to the `COLUMNS` selection in `store.ts`, so every answer that uses it has the field.
- Commit message: `Show the storage place in every product answer`

### Task 3: Products are listed by storage place, then by code, with the unplaced ones last

Covers acceptance criteria 4 (API part) and 5.

- Files: `src/products/store.ts`, `test/product-place.test.ts`.
- Test first: add products with the places `A-10`, `A-03-2`, none and `B-01`, and the codes that make code order differ from place order. Expect `GET /api/products` to list `A-03-2`, then `A-10`, then `B-01`, then the product with no place. Also check the search answer keeps this order.
- Command: `bash scripts/test.sh`. Expected before: fails. Expected after: passes.
- Implementation: in `listProducts`, order by `place = ''`, then `place COLLATE "C"`, then `code`. The first key puts unplaced products last. `COLLATE "C"` compares the text by bytes, so the order does not depend on the database locale.
- Commit message: `List products in storage place order`

### Task 4: The products page shows the storage place as a read-only column

Covers acceptance criterion 4 (page part). The add form gets no place field.

- Files: `src/products/routes.ts` (the `productsPage` function), `test/products-place-page.test.ts` (new), written in the style of the existing page tests such as `test/products-count.test.ts`.
- Test first: request the products page and expect a `Place` column header after `Name`, and the place text in its row. Expect the add form to have no `place` input.
- Command: `bash scripts/test.sh`. Expected before: fails. Expected after: passes.
- Implementation: add a `<th>Place</th>` after the Name header and a `<td>` with `product.place` after the name cell in each row. Do not change the add form.
- Commit message: `Show the storage place on the products page`

### Task 5: The API document describes the place

- Files: `docs/api.md`.
- Test first: none; this is documentation. Check by reading the Products section after the edit.
- Implementation: in the Products section, name the optional `place` field in the `POST /api/products` body (at most 20 characters, trimmed), name the `place` field in product answers, and state that `GET /api/products` lists by place, then code, with unplaced products last.
- Command: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Document the storage place in the API`

### Task 6: The build passes and the whole suite is green

- Command: `bash scripts/test.sh` and then `npm run build`. Expected: both pass.
- Implementation: none. If either fails, fix the cause within the change, do not skip the check.
- Commit message: none (verification only).

## Coverage of the acceptance criteria

1. Optional `place` of at most 20 characters is accepted and stored: Task 1.
2. Without `place`, the empty text is stored: Task 1.
3. `GET /api/products` returns `place`: Task 2.
4. Page and API are ordered by place, then code: Tasks 3 and 4.
5. Unplaced products come after placed ones: Task 3.
6. A place longer than 20 characters is refused with `invalid_input`, nothing added: Task 1.
