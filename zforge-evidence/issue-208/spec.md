# Say so when a product search finds nothing (issue-208, #208)

## Problem
A search on the products page that finds nothing shows an empty table. People cannot tell whether nothing matched or the page is broken.

## Goals
- A search with no result says in words that no product was found.
- The message repeats the text that was searched for.
- No empty table is shown under that message.
- The page looks as before when there is no search, or when products are found.

## Non-goals
- No change to the products API.
- No change to other pages.
- No change to how the search matches products.

## Design
Files to change:
- `src/products/routes.ts`, function `productsPage`.
- `test/products-search.test.ts`: new tests for the page.
- `test/products-count.test.ts`: the helper `between()` reads up to `<div class="table">`, which is absent with no result. Let its pattern stop at `<div class="table">` or `<p>No products found`, whichever comes first. The expected count lines stay the same.

Approach: when the search text is not empty and the search returns no product, render `<p>No products found for "<search>"</p>` in place of the `<div class="table">` block. Otherwise render the table as today. This matches the plain paragraphs other pages use for empty lists.

Keep the source change small, well under 25 lines in the one source file. Open the condition on the `<div class="table">` line and close it on the matching `</div>` line. Leave the table lines between them as they are, without re-indenting.

The search text is the trimmed text the page already uses. It goes through the `html` template, so it is shown as text and never as markup.

The count line (for example `0 of 6 products`), the search box and the "Add a product" form stay.

## Alternatives
- A message row inside the table: rejected, because the ticket says the empty table is not shown.
- Removing the count line when nothing is found: rejected, because the ticket does not ask for it.

## Acceptance criteria
1. A search on the products page that finds no product shows `No products found for "<the search text>"`.
2. That page shows no product table.
3. Markup in the search text is shown as text in the message.
4. A search that finds products shows the table and no such message.
5. Without a search, or with only spaces, the page is as before, even when there are no products.

## Risks and rollback
The risk is low: only what one page displays changes, with no data or API change. To roll back, revert the pull request.

## Assumptions
- The count line, such as `0 of 6 products`, stays above the message.
- The message shows the search text without leading or trailing spaces.

## Open questions
None.
