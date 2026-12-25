# Say how many warehouses there are on the warehouses page

## Why

The warehouse manager counts the rows of the warehouses page by hand. The page should say how many warehouses there are.

## What changed

Planned: the warehouses overview page (`GET /warehouses`) shows one sentence with the number of warehouses, between the heading and the table: "1 warehouse" for one, "N warehouses" otherwise (including "0 warehouses"). The change is limited to `warehousesPage` in `src/warehouses/pages.ts`, with tests in `test/warehouses-page.test.ts`.

## How verified

Not built yet. Planned: the tests for the overview page check the sentence for zero, one and several warehouses, that it matches the table rows, and that the existing warehouse tests still pass (`bash scripts/test.sh`), followed by `npm run build`.

## Risk and rollback

Low risk: one paragraph on one page, with no data or schema change. Roll back by reverting the commit.

## Out of scope

Other pages, the navigation, the warehouse detail page and the API are not changed.
