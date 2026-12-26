# Remove a line from a draft order (issue-182, #182)

## Problem

A line added to a draft order cannot be taken off. When the wrong product was added, staff have to cancel the whole order and start again.

## Goals

- Staff and admins can remove one line from a draft order, on the order page and over the API.
- Orders that are not drafts keep their lines unchanged.

## Non-goals

- Changing the quantity of a line (out of scope in the ticket).
- Undo, or a history of removed lines.
- Removing several lines in one call.
- Changes for customer accounts: they stay read-only.

## Design

Store (`src/orders/store.ts`): a new `removeLine(pool, orderId, lineId)` runs in one transaction, like `addLine`:

1. Lock the order with `lockOrder`, so that removing and placing the same order take turns. An unknown order is 404.
2. If the status is not `draft`, refuse with 409 `not_draft`.
3. Delete the line with both its id and the order id in the condition. If no row was deleted, answer 404 `not_found` (the line).
4. Return the order as `getOrder` reads it.

Routes (`src/orders/routes.ts`):

- `POST /api/orders/:id/remove-line` with `{ "lineId": 3 }` answers 200 with the order.
- `POST /orders/:id/remove-line` is the form behind the button. It converts `lineId` with `formWhole` and redirects to `/orders/:id`.
- `lineId` is read like the other ids: a whole number from 1 to the largest integer id, else 400 `invalid_input`.
- Neither route is `customerAllowed`, so a customer account gets 403.

Page (`src/orders/pages.ts`): the line table gets one extra column with a `Remove` button per line, a small form with a hidden `lineId`. The column exists only for staff and admins on a draft; the customer view and other statuses render as they do now.

Documentation (`docs/api.md`): add the call to the orders table, and add it to the error rows that list calls by name: `invalid_input`, `too_large`, `foreign_origin`, `not_found` (order or line), `not_draft` (also reworded to cover removal) and `internal_error`.

Tests: add `remove-line` to the named writes a customer is refused in `test/access-customer.test.ts`.

Nothing else needs to change: there is no migration, totals are computed from the stored lines, a draft reserves no stock, and invoices and returns exist only for orders that have left draft.

## Alternatives

- A `DELETE /api/orders/:id/lines/:lineId` call: rejected, because the ticket names the call and the router supports only GET and POST.
- Marking the line as removed instead of deleting it: rejected, because every query on order lines would need a filter and the ticket asks for no history.

## Acceptance criteria

1. On the page of a draft order, staff and admins see a `Remove` button on each line; pressing it removes that line only and shows the order page again.
2. The page of a placed, shipped or cancelled order, and the page as a customer sees it, has no `Remove` button.
3. `POST /api/orders/:id/remove-line` with the id of a line of that draft answers 200 with the order in the same shape as the other order calls; its `lines` no longer include that line and the other lines are unchanged. The order page then shows totals computed from the remaining lines.
4. The API call and the form on a placed, shipped or cancelled order answer 409 `not_draft` and remove nothing.
5. The API call and the form on a draft with the id of a line of another order, or of no line, answer 404 `not_found` and remove nothing.
6. The call on an unknown order answers 404 `not_found`.
7. A missing `lineId`, or one that is not a positive whole number within the id range, answers 400 `invalid_input` and removes nothing.
8. A customer account gets 403 from the API call and from the form, and nothing is removed.
9. Removing the last line leaves a draft with no lines; placing it answers 409 `no_lines`.
10. `docs/api.md` describes the call and its errors.

## Risks and rollback

- A removal is permanent. Adding the product again takes the price that applies then, which can differ from the removed line's price.
- A removal and a placing at the same time must not leave a placed order changed; the order lock covers this.
- No schema change and no new dependency. Reverting the pull request removes the feature; lines already removed stay removed.

## Assumptions

- "For any other order" in the ticket means an order that is not a draft.
- A non-draft order answers 409 `not_draft` whatever line id of the right form is sent.
- Removing the last line is allowed.
- The button removes at once, without a confirmation step, as the other order buttons do.

## Open questions

None.
