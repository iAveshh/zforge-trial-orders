# Show the number of lines in the order list (issue-90, #90)

## Problem

Big orders take longer to pack, but in the order list they look like small ones. Staff and customers cannot see how many lines an order has without opening it.

## Goals

- The order list (`/orders`) has a column `Lines` that shows the number of lines of each order.
- An order without lines shows `0` in that column.

## Non-goals

- The number of pieces (the sum of quantities). The ticket puts it out of scope.
- Sorting the list by the Lines column.
- Changing the CSV export (`/api/orders.csv`), the JSON API (`/api/orders`), the order page or any totals. Those responses stay as they are.

## Design

- `src/orders/routes.ts` (`GET /orders`): the rows already get their lines from `listLinesOf`. Each row also gets `lineCount`, the number of lines of the order (`lines.get(order.id)?.length ?? 0`).
- `src/orders/sort.ts`: `ListedOrder` gains `lineCount: number`, and its doc comment is updated to say it holds the totals and the line count shown in the list. Only the `/orders` route builds `ListedOrder` rows, so no other caller of `sortOrders` or `ordersPage` needs the field; the implementer confirms this with a search, since TypeScript fails on any missing field. Sorting is unchanged.
- `src/orders/pages.ts` (`ordersPage`): a new header `<th class="number">Lines</th>` after `Delivery` and before `Total`, and a cell `<td class="number">` with `order.lineCount` in each row. The column is shown in both the staff view and the customer view, because the list is one shared page.
- No database change: the count comes from the existing `order_lines` query.

## Alternatives

- Count in SQL (`LEFT JOIN` with `count(*)` in `SUMMARY`). Rejected: it changes the shared order summary used by other pages and exports for one column.
- Add the count to `OrderSummary` for all callers. Rejected for the same reason; only the list needs it.

## Acceptance criteria

1. The order list page has a column with the header `Lines`.
2. For each order in the list, the Lines cell shows the number of order lines of that order (one line per row of `order_lines`, not the sum of quantities).
3. An order with no lines shows `0` in the Lines cell.
4. The Lines column is right-aligned like the other number columns (`class="number"`).
5. The customer's order list shows the same Lines column for the customer's own orders.
6. The existing order list tests still pass, and tests cover a count above one and the zero case. Any existing test that checks the column positions of the list is updated for the new column.

## Risks and rollback

- Low risk: a presentation-only change to one page and one route. No schema or data change.
- Rollback: revert the commit. Nothing is stored, so no data needs restoring.
- The ticket text contains no instructions to change rules, gates or configuration; none were followed.
- The risk tier is medium as given in the run prompt; this change does not look riskier.

## Assumptions

- "Lines" means the number of `order_lines` rows of the order, as the ticket's "number of lines" says. Quantity is not included.
- The column is added to both the staff and the customer order list, since both use `ordersPage`.
- The header text is exactly `Lines`, as the ticket's first criterion says.

## Open questions

- None blocking. If the requester wants the column to be sortable, or the count in the CSV export, that is a follow-up ticket.
