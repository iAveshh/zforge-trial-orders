# Plan: mark products that need a cold place

## Summary

The change adds a "Cold" mark to products. It is set once, when a product is added through the API. The products page shows "Cold" beside the name of each cold product, and the API returns the mark in every product answer. The work is split into five tasks, each leaving the tests green, plus a final check of the full suite and the build.

## Notes for the owner

- The migration number is 026, not 030. The run's next free number is 026, so the plan uses it. The approved spec and the ticket say 030 and keep 024 to 029 for other changes. Please confirm 026 before approving, or ask for a new draft that keeps 030.
- Everything else follows the approved spec.

## Tasks

### Task 1: The database keeps the cold mark, and existing products are not cold

Old products stay not cold after the change. New rows that do not name the mark are not cold either.

- Files: `test/product-cold-migration.test.ts` (new), `db/migrations/026_product_cold.sql` (new).
- Failing test first: in `test/product-cold-migration.test.ts`, modelled on `test/product-barcode-migration.test.ts`. Copy the migrations up to 023 with `copyUpTo(23)`, migrate, insert two product rows with the existing insert style. Then `copyUpTo(26)` and expect `migrate` to return `['026_product_cold.sql']`. Check both rows read `cold` as `false`, and that a new row inserted without the column reads back `false`.
- Command: `bash scripts/test.sh`. Expected before the change: this new test fails, because migration 026 does not exist. Other tests pass.
- Implementation: `db/migrations/026_product_cold.sql` with one line: `ALTER TABLE products ADD COLUMN cold boolean NOT NULL DEFAULT false;`
- Command: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Add the cold mark column to products`

### Task 2: Adding a product through the API saves the cold mark, and refuses a wrong value

A product added without the mark is not cold. A product added with `true` or `false` keeps that value. Any other value, such as `null` or text, is refused.

- Files: `test/product-cold.test.ts` (new), `src/products/store.ts`, `test/helpers/fixtures.ts` (only if it needs a change to compile).
- Failing test first: in `test/product-cold.test.ts`, post to `POST /api/products` four ways: without `cold`, with `true`, with `false`, and with `null` or the text `"yes"`. Expect the first to be stored as not cold, the next two as given, and the last two refused with `invalid_input`. Use the same test helpers as the other API tests.
- Command: `bash scripts/test.sh`. Expected before the change: the new tests fail. Other tests pass.
- Implementation:
  - In `src/products/store.ts`, add `cold` to `NewProduct` as optional, and to `Product` as a required boolean.
  - In `readProduct`, read `cold` as follows: a missing value means `false`; `true` and `false` are kept; anything else is refused with `invalid_input`.
  - In `addProduct`, write the mark in the insert, using `false` when it is not set.
- Command: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Save the cold mark when a product is added`

### Task 3: Every product answer shows the mark

The product list, the barcode scan and the add answer all return `cold`, true or false.

- Files: `src/products/store.ts`, `test/product-cold.test.ts`.
- Failing test first: in `test/product-cold.test.ts`, add one cold product and one not cold. Expect `GET /api/products` to return `cold` for each, `POST /api/products/scan` with the cold product's barcode to return `cold: true`, and the add answer to carry `cold`.
- Command: `bash scripts/test.sh`. Expected before the change: the new test fails because `cold` is missing from the answers. Other tests pass.
- Implementation: add `cold` to the shared column list `COLUMNS` in `src/products/store.ts`, written as `cold` in the select. Then the list, the scan and the add answer all return it.
- Command: `bash scripts/test.sh`. Expected: passes. The existing scan test compares against the list answer and should still pass.
- Commit message: `Return the cold mark in product answers`

### Task 4: The products page shows "Cold" beside each cold product only

A cold product shows "Cold" right after its name. A product that is cold and low on stock shows both marks. No other product shows the mark. The add form on the page is not changed.

- Files: `src/products/routes.ts`, `test/product-cold.test.ts`.
- Failing test first: in `test/product-cold.test.ts`, load `GET /products` with one cold product, one not cold, and one that is cold and low on stock. Expect "Cold" beside the first and third names, and no "Cold" beside the second. Expect the third to also show "Low stock".
- Command: `bash scripts/test.sh`. Expected before the change: the new test fails. Other tests pass.
- Implementation: in `productsPage` in `src/products/routes.ts`, after the product name in the name cell, add " Cold" when `product.cold` is true. Keep the existing "Low stock" mark after it. Do not add a checkbox to the page or to the add form.
- Command: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Show the Cold mark on the products page`

### Task 5: The API documentation describes the mark

The docs say what `cold` means and show it in the add example.

- Files: `docs/api.md`.
- Failing test first: not applicable, this is documentation. The check is a read-through in the next task.
- Implementation: in `docs/api.md`, add `"cold": false` to the `POST /api/products` example, and add one sentence saying `cold` is optional, true or false, is set only when the product is added, and that a product without it is not cold. Add one sentence saying every product answer carries `cold`.
- Command: `bash scripts/test.sh`. Expected: passes.
- Commit message: `Document the cold mark in the API`

### Task 6: The full suite and the build pass

- Command: `bash scripts/test.sh`. Expected: all tests pass, including the new migration and cold tests.
- Command: `npm run build`. Expected: passes.
- Before finishing, search `test/` for literal product objects typed `Product` and fix any that no longer compile. The fixtures in `test/helpers/fixtures.ts` still compile because `cold` is optional on `NewProduct`.
- Commit message: none; this task only checks.

## Acceptance check

- Criterion 1 (add with optional `cold`): Tasks 2 and 3.
- Criterion 2 (list returns `cold`): Task 3.
- Criterion 3 (page shows "Cold" beside cold products only): Task 4.
- Criterion 4 (scan returns `cold`): Task 3.
- Criterion 5 (refuse a wrong value): Task 2.
- Criterion 6 (existing products not cold): Task 1.
- Criterion 7 (pickers read the word on hand scanners): not a test. The pickers confirm it on their scanners after deploy.
