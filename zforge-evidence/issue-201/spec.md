# Show how many pieces lie in a warehouse (issue-201, #201)

## Problem

To see how full a warehouse is, a person has to add up the quantities on the warehouse page by hand.

## Goals

- The page of a warehouse says how many pieces lie there in all.

## Non-goals

- The list of all warehouses (`/warehouses`).
- The API.
- Capacity, fill level or a percentage.
- Any change to how stock is stored or moved.

## Design

A web-only change in `src/warehouses/pages.ts`. `warehousePage` already receives the products of the warehouse, which are exactly the rows of the table. It adds up their `quantity` values and shows the result in one paragraph, `<p class="count">`, between the page heading and the table, as the warehouses list does for its count.

- A sum of 1 reads `1 piece`; every other sum, including 0, reads `N pieces`.
- The number is written as plain digits, with no thousands separator, like the quantities in the table.
- The sum is the stock that lies in the warehouse. Pieces held by placed orders still lie there until the order ships, so they are counted.
- The sum is worked out from the same rows as the table, so the two cannot disagree. It needs no new query, route, migration or style.
- Each page is rendered from the database on every request, so after a move both the source and the destination page show their new sums.

Tests go in `test/warehouses-page.test.ts` and match the whole paragraph (`<p class="count">1 piece</p>`), because `1 piece` alone is also part of `1 pieces` and `11 pieces`. README and `docs/api.md` do not change.

## Alternatives

- A `SUM` query in the store: a second read that could disagree with the table it sits above, for no gain.
- A total row at the foot of the table: the ticket asks for the sum above the table.

## Acceptance criteria

1. The page of a warehouse shows exactly once, after its heading and before its table of products, the sum of all quantities in that table as `N pieces`, for example `12 pieces` for rows of several products.
2. When the sum is 1 the page says `1 piece`, not `1 pieces`.
3. The page of a warehouse with no product rows, and of one whose rows all have quantity 0, says `0 pieces`.
4. After a move of pieces from one warehouse to another, the source page shows its sum lowered by the moved quantity and the destination page shows its sum raised by it.

## Risks and rollback

- Low risk: a display-only change to one server-rendered page, with no data, schema or API change. The only added value is a number computed from integers, so it brings no new escaping concern.
- The page already reads every row it shows, so adding them up costs next to nothing.
- Rollback: revert the pull request.

## Assumptions

- "Pieces that lie there" means the stock quantities as the table shows them, not the free stock left after placed orders.
- The line reads just `N pieces`, as in the ticket's example, with no further label.

## Open questions

None.
