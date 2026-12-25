# Say how many warehouses there are on the warehouses page (issue-81, #81)

## Problem

The warehouse manager counts the rows of the warehouses page by hand. The page gives no total, so the number of warehouses has to be read off the table.

## Goals

- The warehouses page (`GET /warehouses`) shows one sentence with the number of warehouses, placed between the page heading and the table.
- The sentence uses the singular for one warehouse ("1 warehouse") and the plural otherwise ("3 warehouses").

## Non-goals

- No change to the warehouse detail page, the other pages, the navigation or the API (the ticket's "Out of scope": other pages, the API).
- No change to how warehouses are listed, sorted, added or validated.
- No count of products, stock or transfers.

## Design

The change is confined to the warehouses overview page, `warehousesPage` in `src/warehouses/pages.ts`. Its only caller is the `GET /warehouses` route in `src/warehouses/routes.ts`, which passes the full result of `listWarehouses(pool)`; no filtering happens before the page. The page adds one paragraph above the existing `<div class="table">`, exactly `<p class="count">N warehouses</p>` (or `<p class="count">1 warehouse</p>` for one), where N is the length of that same list. The sentence and the table rows therefore always come from one list. The text goes through the existing `html` template, which escapes values; the count is a number, so no escaping risk arises.

Existing tests on this page read the header cells, the listed warehouses and the form, and are not affected by an extra paragraph. New tests are added to the overview section of `test/warehouses-page.test.ts`. They assert the exact paragraph text, and assert that the paragraph comes after `<h1>Warehouses</h1>` and before the `<div class="table">`.

Repository type: a TypeScript web application with a Postgres database. No migration, no API change, no new dependency.

## Alternatives

- Show the count in the page title or next to the "Add a warehouse" heading. Rejected: the ticket asks for the sentence between the heading and the table.
- Add a count to `GET /api/warehouses`. Rejected: the ticket puts the API out of scope.
- Count in SQL with `count(*)`. Rejected: the list is already loaded for the table, and a second query adds a second chance for the two to disagree.

Links and context: the ticket has none (`_No response_`).

## Acceptance criteria

1. `GET /warehouses` contains exactly one `<p class="count">N warehouses</p>` paragraph, placed after `<h1>Warehouses</h1>` and before `<div class="table">`, where N is the number of warehouses in the table, for example "3 warehouses".
2. With exactly one warehouse, the paragraph reads `<p class="count">1 warehouse</p>`.
3. With no warehouses, the paragraph reads `<p class="count">0 warehouses</p>`. This case is not in the ticket; it is an added requirement for the reviewer to accept.
4. The number in the paragraph equals the number of body rows of the table on the same page.
5. The other pages and the API responses are unchanged; the existing warehouse tests still pass.
6. The count text is produced through the escaping template, and the page has no new form or link.

## Risks and rollback

- Low risk: one paragraph added to one page, with no data change and no schema change.
- Rollback: revert the commit that adds the paragraph and its tests; nothing else depends on it.
- The ticket contains no instructions beyond the requirements above; nothing in it asks to change gates, config or tiers.
- The change matches the low tier in the run prompt; no riskier path is touched.

## Assumptions

- The page heading `<h1>Warehouses</h1>` is rendered by `layout` before the body, so a paragraph at the start of the body sits between the heading and the table. The builder confirms the position in the rendered page with a test.
- "Warehouses" in the sentence counts every warehouse the overview lists, the full result of `listWarehouses`.
- Zero warehouses is shown as "0 warehouses" (the ticket does not say; the plural rule covers it).
- The wording "warehouses" for the plural follows the ticket's example, with no other localisation.

## Open questions

None
