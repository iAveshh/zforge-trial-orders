# Say how many price lists there are on the price lists page (issue-83, #83)

## Problem

Sales wants to see the number of price lists at a glance. Today the price lists page (`/price-lists`, rendered by `priceListsPage` in `src/price-lists/pages.ts`) lists the lists in a table but never states how many there are, so the count has to be counted by eye.

## Goals

- The price lists page states the number of price lists in one sentence, placed between the page heading and the table.
- The sentence reads "N price lists" for N other than 1, and "1 price list" for exactly one list.

## Non-goals

- No change to other pages, including the customer, order and detail pages.
- No change to the JSON API (`/api/price-lists`) or to `docs/api.md`.
- No change to the table columns, the add-a-list form or the price list detail page.
- No new count in the navigation or in any other page.

## Design

- In `priceListsPage` (`src/price-lists/pages.ts`), add one paragraph directly after the page heading that `layout` renders (`<h1>` with the title "Price lists"), before the existing empty-or-table branch, so it is shown in both cases. The paragraph text is `${lists.length} price list` followed by `s` unless `lists.length === 1`, for example "4 price lists" or "1 price list".
- With zero lists the paragraph says "0 price lists", and the existing "There are no price lists yet." message stays in place of the table (see Assumptions).
- The count is `lists.length`, the same array the table is built from, so it cannot disagree with the table rows.
- Text is produced through the existing `html` tagged template, so it is escaped like the rest of the page; the number is a plain integer and needs no escaping.
- Tests: extend `test/price-list-pages.test.ts`. The current file shares one app across all its tests and never removes lists, so the zero and one cases run in their own `describe` block with a fresh `startApp()` (own app, own database state) so the page can hold exactly zero or exactly one list. Several-list cases use the shared app. One test compares the count on the page with the length of `GET /api/price-lists` on the same app.

Repository type: an application with a server-rendered HTML page; the change touches one template function and its tests only, no schema, no migration, no configuration.

## Alternatives

- Count in the page heading (for example "Price lists (4)"). Rejected: the ticket asks for a sentence between the heading and the table, and a heading change would also affect the page title.
- Compute the count in the route and pass it in. Rejected: `lists.length` is already available in `priceListsPage`, so a new parameter adds coupling for no gain.
- Show the count only when there is at least one list. Rejected for now: the ticket's wording covers "how many there are", and "0 price lists" is the more consistent answer; if the requester prefers hiding it, that is a one-line change at review.

## Acceptance criteria

1. On `GET /price-lists`, between the page heading and the price lists table stands one sentence giving the number of price lists, for example "4 price lists" (with one or more lists).
2. With exactly one price list, the sentence reads "1 price list".
3. With zero price lists, the sentence reads "0 price lists" and the page still shows "There are no price lists yet." in place of the table; the zero case is the only one with a second sentence, and it is the empty-state message.
4. The count equals the number of rows in the table and the number of lists returned by `GET /api/price-lists` on the same app, checked by a test.
5. The sentence is produced through the HTML template and is escaped like the rest of the page.
6. No other page, API route or documentation file changes.

## Risks and rollback

- Low risk: a presentation-only change to one template function. Rollback is reverting the commit that touches `src/price-lists/pages.ts` and its test file.
- The ticket's acceptance criterion 1 literally says "the table"; with zero lists there is no table, so the spec uses the empty-state message as the position reference (Assumptions).
- The ticket text contains no instructions to change gates, configuration, secrets or other rules; nothing in it was acted on.
- The tier is medium, as in the run prompt; the change does not look riskier than that.

## Assumptions

- The count sentence is shown on the page even when there are no lists, reading "0 price lists". The ticket only gives examples for 1 and 4, so this is a judgement call made here to keep the page consistent.
- The "heading" is the `<h1>` that `layout` renders from the title "Price lists"; the sentence goes directly under it.
- "Price list" is the singular and "price lists" the plural in the sentence, with no localisation.

## Open questions

- Should the count appear with zero lists ("0 price lists") or be hidden there? Answering this in a PR comment changes only the empty case in Design and criterion 3.
