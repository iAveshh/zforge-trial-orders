# Keep the storage place of a product (issue-223, #223)

## Problem

Pickers do not know on which shelf a product lies. The product list also has no order that follows the walk through the store.

## Goals

- A product can be given a storage place when it is added, such as `A-03-2`.
- The product answers in the API show the storage place of each product.
- The product list, on the page and in the API, is in storage place order, then by code.
- Products without a storage place are listed after all the others.

## Non-goals

- No input field for the storage place on the products page. Adding a product on the page leaves the place empty.
- No way to change the storage place of a product that already exists. The API has no such route today, and this change adds none.
- No check that a place exists in a warehouse or on a map.

## Design

Storage place is a short text on each product. An empty text means no place.

- `db/migrations/024_product_place.sql` (new): adds the column `place` to `products` as text, not null, default `''`. Existing products get the empty text. A constant default on a new column does not rewrite the table. If another change takes number 024 first, zforge renumbers this file.
- `src/products/store.ts`:
  - `NewProduct` gains `place?: string`. A missing value means `''`, so the existing callers in `src/seed.ts` and the tests compile unchanged.
  - `Product` gains `place: string`. `COLUMNS` selects `place`, so every product answer has it.
  - `readProduct` reads an optional `place` with `readText(fields, 'place', 'Place', { max: 20, optional: true })`. It is trimmed, and a longer value is refused with `invalid_input`.
  - `addProduct` inserts `place` next to the other columns, using `''` when it is missing.
  - `listProducts` orders by `place = ''`, then `place COLLATE "C"`, then `code`. The first key puts products without a place last. `COLLATE "C"` compares the bytes of the text, so the order does not depend on the database locale. `A-03-2` comes before `A-10`.
- `src/products/routes.ts` (`productsPage`): the products table gets a read-only `Place` column after `Name`. The add form gets no place input.
- `docs/api.md`: the Products section names the optional `place` in the `POST /api/products` body and the `place` field in product answers. It states the ordering of `GET /api/products`.
- Tests, run through `bash scripts/test.sh`: one API test per acceptance criterion, including the 20-character refusal and the ordering with the spec's own example `A-03-2`.

Repository type: an application with a Postgres database and a TypeScript API and page. Schema changes are numbered SQL files in `db/migrations/`.

## Alternatives

- Store the place in a separate table keyed by product. Rejected: one text per product is enough, and a second table adds a join to every product query.
- Sort in the page and not in the API. Rejected: the ticket asks for the same order in both, and the query is the one place both read from.
- Use a nullable column with no default. Rejected: the ticket says a product without a place has the empty text, and one value for "no place" is simpler to sort.

## Acceptance criteria

1. `POST /api/products` accepts an optional `place` of at most 20 characters, for example `A-03-2`, and stores it.
2. Without a `place`, `POST /api/products` stores the empty text as the place.
3. `GET /api/products` returns `place` for each product.
4. The product list on the page and `GET /api/products` are ordered by place, then by code.
5. Products without a place are listed after all products with a place.
6. A `place` longer than 20 characters is refused with `invalid_input` and nothing is added.

## Risks and rollback

- Schema change: a new column on `products`. The migration is additive and runs before the new code reads the column. Rollback: a new migration drops the column and the code change is reverted. No data other than `place` is lost.
- Ordering: the product list changes order only for products that have a place. All existing products start with no place and keep their order by code.
- The page gets one more column. Pages that show the product table gain it too.
- The ticket text has no instruction beyond its requirements. Nothing in it asks for a change to rules, gates or settings.

## Assumptions

- The place is trimmed like the other text fields, and its length counts after trimming.
- Places are compared as bytes, so a zero-padded place such as `A-03-2` sorts in walk order. `A-3` would sort after `A-10`.
- The page shows the place as a read-only column; the ticket excludes only an input field for it.
- The product answers gain a `place` field. Every existing field keeps its name and shape.
- No edit route exists for products, so a place is set only when a product is added.

## Open questions

None.
