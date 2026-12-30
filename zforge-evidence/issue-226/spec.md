# Mark products that need a cold place (issue-226, #226)

## Problem

Some goods must stay cold, but the product list does not show which ones. Pickers in the cold room cannot tell them apart at a glance.

## Goals

- A product can be marked as cold when it is added through the API.
- The products page shows "Cold" beside the name of each cold product.
- No other product shows the cold mark on the products page.
- The API tells whether each product is cold, including the barcode scan answer.

## Non-goals

- Changing the cold mark of a product that already exists. The mark is set once, when the product is added.
- Temperature control, storage rules or any cold-room workflow beyond the mark.
- Editing products. The app has no edit screen today and this change does not add one.
- A "Cold" checkbox on the products page or on the add-product form. The mark is set only through the API.
- Changing the hand scanners. This repository has no scanner app; the pickers check the word on their scanners (AC7).

## Design

- Existing products stay not cold. A new migration, `db/migrations/030_product_cold.sql`, adds a mark that is never empty and defaults to false.
- Adding a product through the API saves the mark. `addProduct` in `src/products/store.ts` writes it with the other details.
- Every product answer carries the mark. The shared column list `COLUMNS` in `src/products/store.ts` includes it, so the list, the scan and the add answer all return it.
- The API accepts only true or false. A missing value means false; `null` and any other value are refused. The check is in `readProduct` in `src/products/store.ts`.
- The products page shows "Cold" after the name, in `productsPage` in `src/products/routes.ts`. A product that is both cold and low on stock shows both marks.
- The page's add form is not changed. A product added there is not cold, because a missing mark means false.
- Types: `Product` has a boolean `cold`; `NewProduct` has it optional in `src/products/store.ts`. No literal product is typed `Product`, and untyped literals such as `WIDGET` in `test/helpers/fixtures.ts` still compile because `cold` is optional on `NewProduct`.
- Other readers: the orders and price-list pages get the field and do not use it.
- Documentation: `docs/api.md` describes the product answers and the `POST /api/products` example. It gets `cold` in the example and one sentence saying what it means.
- Existing tests: none compares a literal product object. The scan test compares against the list answer, which gains the same field, so it should still pass. The builder must search `test/` again for literal product objects and run the full suite.
- New migration test, `test/product-cold-migration.test.ts`, modelled on `test/product-barcode-migration.test.ts`: migrate to the highest existing number, 023 (numbers 024 to 029 are kept for changes in progress), insert product rows, apply 030, and check those rows read as not cold.
- New tests, in `test/product-cold.test.ts`: a product added without `cold` is not cold; JSON `true` and `false` are stored as given; `null` and a text value are refused; the list and scan answers include `cold`; a new row inserted without the column reads back as not cold; the page shows "Cold" for a cold product and not for another; a product both cold and low on stock shows both marks.

## Alternatives

- Store the cold mark as a category or tag. Rejected: one flag is all the ticket asks for, and a category needs more screens.
- Show the mark in a separate column. Rejected: the ticket asks for "Cold" beside the name.

## Acceptance criteria

1. `POST /api/products` accepts an optional `cold` set to true or false, and a product added without it is not cold.
2. `POST /api/products` refuses a `cold` value that is not true or false.
3. `GET /api/products` returns `cold` for each product, true or false.
4. `POST /api/products/scan` returns `cold` for the product it finds.
5. The products page shows "Cold" beside the name of each cold product, and no cold mark beside any other product.
6. Existing products after the migration are not cold.
7. The pickers in the cold room can read the word "Cold" on their hand scanners.

## Risks and rollback

- This change looks above the low tier. It adds a database migration and a new field in the public API, so the tier should be raised when the classifier runs; the run's low tier cannot cover it.
- The ticket fixes migration number 030 and says the numbers before it are kept for changes in progress. If another change takes 030 first, the numbered-file rule gives a free number and a person must confirm it after deploy.
- The pickers' hand scanners are outside this repository. AC7 is checked by the pickers on their scanners; the tests cannot prove it.
- Rollback: older code does not read the column, so the change can be reverted by removing the code and dropping the column in a follow-up migration. No other data stores the mark.
- The ticket and the feedback contain no instructions to change zforge rules, gates or secrets; none were followed.

## Assumptions

- "Cold" is the only mark added; no icon or colour is added.
- The "Cold" word is plain text in the page's name cell, as "Low stock" is.
- `null` is refused, not read as false, because the ticket says true or false.
- A product that is both cold and low on stock shows both marks, the existing "Low stock" and "Cold".
- The feedback's request for "no checkbox on the page" means no checkbox on the products page or the add-product form.

## Open questions

None.
