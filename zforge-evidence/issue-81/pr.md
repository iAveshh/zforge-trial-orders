# Say how many warehouses there are on the warehouses page

## Why

The warehouse manager counts the rows of the warehouses page by hand. The page gives no total, so the number of warehouses has to be read off the table.

## What changed

The warehouses overview page (`GET /warehouses`) now shows one sentence with the number of warehouses, between the page heading and the table: "1 warehouse" for one warehouse, and "N warehouses" otherwise, including "0 warehouses" when there are none. The count comes from the same list as the table rows, so the two always agree. The change is in `warehousesPage` in `src/warehouses/pages.ts`, with tests in `test/warehouses-page.test.ts`. The warehouse detail page, the other pages, the navigation and the API are unchanged.

## How verified

Command run: `bash scripts/test.sh && npm run build`. Result: typecheck passed, the whole test suite passed, and the build succeeded.

Manual check: the diff against the base branch was read, and it changes only the overview page and its tests. The reviewer subagent checked the change and the test output, and returned APPROVE.

Clash check: the sentence added by the warehouses page change for issue-82 is still between the heading and the table, and its test passes. The count paragraph now comes before that sentence, not directly under the heading as issue-82's design describes. This is recorded as an open nit in the review.

Not verified: no browser check of the rendered page was made, so the spacing of the new paragraph is not checked visually.

Acceptance criteria:
- AC1: `test/warehouses-page.test.ts` "shows the count paragraph once, between the heading and the table, with the number of listed warehouses (AC1, AC4)" - passed
- AC2: `test/warehouses-page.test.ts` "reads 1 warehouse with exactly one warehouse (AC2)" - passed
- AC3: `test/warehouses-page.test.ts` "reads 0 warehouses with no warehouses (AC3)" - passed
- AC4: `test/warehouses-page.test.ts` "shows the count paragraph once, between the heading and the table, with the number of listed warehouses (AC1, AC4)" - passed
- AC5: the existing suite, including the existing warehouse tests, in `bash scripts/test.sh`, and `npm run build` - passed
- AC6: manual check of the diff: the count goes through the escaping `html` template, and the page adds no form or link - passed

## Risk and rollback

Low risk: one paragraph added to one page, with no data change and no schema change. To roll back, revert the commit that adds the paragraph and its tests; nothing else depends on it.

## Out of scope

The warehouse detail page, the other pages, the navigation, the API, and the way warehouses are listed, sorted, added or validated. No count of products, stock or transfers.
