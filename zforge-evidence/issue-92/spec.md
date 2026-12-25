# Mark overdue orders in the order list (issue-92, #92)

## Problem

Nobody notices when a placed order should already have been delivered. The order list shows the delivery date in its own column but gives no sign that the date has passed, so late orders are easy to miss.

## Goals

- In the order list, a placed order whose delivery date is before today (UTC) shows the word `Overdue`.
- Drafts, shipped orders and cancelled orders are never marked, whatever their dates.

## Non-goals

- E-mails to the customer or to staff about late orders (the ticket's Out of scope).
- Changes to the order page, the orders CSV export, the customer-detail orders table (`src/customers/routes.ts`), sorting or filtering.
- Storing an overdue flag in the database: the mark is computed when the list is rendered.

## Design

- `src/orders/pages.ts`, `ordersPage`: take a `today` argument (a `YYYY-MM-DD` string) besides the existing `orders` and `customerView` arguments. The only caller is `src/orders/routes.ts:102`, which passes `new Date().toISOString().slice(0, 10)`, the same form the existing `day` helper in `pages.ts` uses for UTC dates.
- In the Status cell, when the order's status is `placed` and its `deliveryDate` is a string that sorts before `today`, render the status followed by the word `Overdue` (for example `placed Overdue`). The comparison is a plain string comparison of `YYYY-MM-DD` values; it is correct only because `src/db/pool.ts` maps the DATE type to plain text. A delivery date equal to `today` is not overdue.
- The decision is a small exported pure helper, for example `isOverdue(order, today)`, so tests pass a fixed `today` directly and need no fake timers.
- No schema change, no migration, no new route. The customer order list (`customerView`) gets the same mark, because the customer sees the same delivery column on the same list.
- Delivery dates are set by `deliveryDate()` in `src/orders/delivery.ts` when `placeOrder` runs (`src/orders/store.ts`). Drafts have none. A cancelled order can keep its `delivery_date` (`cancelOrder` allows placed to cancelled), so the status check, not the date, is what keeps cancelled orders unmarked.

## Alternatives

- Mark overdue orders with a CSS class and a colour only: rejected, the ticket asks for the word `Overdue`, which also works for text-only readers and for tests.
- Store an `overdue` column updated by a job: rejected, it adds a schema change and a schedule for a value that can be computed on each render.
- Show a separate Overdue column: rejected as more layout change than the ticket asks for.

## Acceptance criteria

1. A placed order whose delivery date is before `today` (UTC) has the word `Overdue` in its row of the order list.
2. A placed order whose delivery date is equal to or later than `today` does not have the word `Overdue` in the order list.
3. A draft order never has the word `Overdue` in the order list, whatever `today` is.
4. A shipped order never has the word `Overdue` in the order list, even when its delivery date is before `today`.
5. A cancelled order never has the word `Overdue` in the order list, even when its delivery date is before `today`.
6. The staff order list and the customer order list show the same mark for the same order.
7. The order page, the customer-detail orders table and the orders CSV export are unchanged: no `Overdue` text is added to them.
8. The existing order list, order page and CSV tests still pass, and `npm run build` succeeds.

## Risks and rollback

- Date boundary: the comparison uses UTC dates, as the ticket asks. A user in another time zone may see the mark change at a different local hour. Accepted, and stated in the ticket.
- Low risk: a rendering change in one table cell, with the new `today` argument passed from the one caller. No data is written. Rollback is reverting the commit; no data needs restoring.
- The tier stays medium: the change touches `src/**` only and no labels were added. No risk was found that would raise it.
- The ticket text contains no instructions to change gates, config or secrets; nothing was ignored.

## Assumptions

- "Today" means the current UTC calendar date, computed when the list is rendered.
- `placed` is the only status that can be overdue. An order with a null `deliveryDate` is not marked.
- The word `Overdue` is shown in the Status cell next to the status name; no other column changes.
- The customer order list gets the same mark, since the ticket does not limit the mark to staff and the customer sees the same delivery column. The customer-detail table is not part of the order list and stays unchanged.

## Open questions

None
