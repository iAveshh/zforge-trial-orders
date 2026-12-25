# Explain the warehouses page in one sentence (issue-82, #82)

## Problem

New colleagues do not know that a click on a name on the warehouses page opens the stock of that warehouse. The page gives no hint of it.

## Goals

- The warehouses page (`/warehouses`) shows one sentence, between its heading and its table, that tells the reader a click on a name opens the stock of a warehouse.

## Non-goals

- Changes to any other page (the product pages, the stock report, the warehouse stock page itself).
- Changes to the warehouse list, its columns, its add form, or the links.

## Design

- In `src/warehouses/pages.ts`, function `warehousesPage`, add one `<p>` element between the `<h1>` heading (added by `layout`) and the `<div class="table">` block, with the text `Click a name to see the stock of a warehouse.`
- The sentence is static text: no data, no escaping issue, no new route, no new store call.
- The table markup, the add-warehouse form and the `layout` call stay as they are.
- Tests: in `test/warehouses-page.test.ts`, the overview tests already fetch `/warehouses` and parse its header and body cells. Add one test (named after AC1 to AC4) that fetches `/warehouses`, checks the sentence appears after `<h1>Warehouses</h1>` and before `<div class="table">`, checks the warehouse names still link to `/warehouses/<id>`, and checks that `/products` and `/warehouses/<id>` do not contain the sentence. Existing tests must keep passing unchanged.
- `layout` in `src/web/layout.ts` renders `<h1>${title}</h1>` before the page content, so the sentence placed as the first element of the content falls after the heading.

## Alternatives

- Put the sentence in the `layout` helper or under the table: rejected, because the ticket asks for the position between the heading and the table, and `layout` is shared by every page.
- Use a tooltip or a title attribute on each link: rejected, because the ticket asks for one sentence on the page and a tooltip is hidden from new readers.

## Acceptance criteria

1. On `/warehouses`, the sentence `Click a name to see the stock of a warehouse.` appears as text in the page.
2. The sentence appears after the `<h1>Warehouses</h1>` heading and before the warehouse table (`<div class="table">`).
3. The table headers stay `Name` and `City`, and the warehouse names stay links to `/warehouses/<id>`.
4. The sentence is not added to any other page: `/products` and `/warehouses/<id>` do not contain it in the new test.
5. The existing test suite (`bash scripts/test.sh`) passes, and the build (`npm run build`) succeeds.

## Risks and rollback

- Risk: low. The change adds one static text element to one page; no data, schema, route or permission changes.
- Rollback: revert the commit that adds the sentence; the page returns to its previous markup.
- The ticket contains no instructions to change gates, config, or to contact external hosts; none were followed.

## Assumptions

- "Between the heading and the table" means between the `<h1>Warehouses</h1>` heading and the `<div class="table">` block on `/warehouses`, as the ticket's acceptance criterion states.
- The sentence is plain text in the page's own style; no new CSS is needed.
- The tier is low, as the run prompt and the `risk:low` label say.

## Open questions

None
