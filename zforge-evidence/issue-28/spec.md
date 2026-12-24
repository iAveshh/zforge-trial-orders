# Returns: API (issue-28, #28)

## Problem

The warehouse wants to record returns from its own tool, not by hand. Today the database has the return tables and the return rules (issue-27: `returns`, `return_lines`, `src/returns/rules.ts`, `src/returns/refund.ts`), but no API call writes or reads a return. Nothing puts unopened goods back into stock, and nothing reports what a return is worth.

## Goals

- `POST /api/orders/:id/returns` records a return of a shipped order and answers 201 with `id`, `orderId`, `state`, `lines` and `refundCents`.
- A return that the rules forbid is refused with 409 `return_not_allowed`, and nothing is saved.
- Unopened goods go back into product stock in the same transaction as the return; damaged goods do not.
- `GET /api/orders/:id/returns` returns `{ "returns": [ ... ] }` for the order.
- `docs/api.md` describes both calls and the new error code.

## Non-goals

- Paying money back: no payment, refund record or card call. The refund amount is reported only (the ticket's out-of-scope item).
- A returns page in the web interface.
- Editing, cancelling or deleting a return.
- Exchanges, partial shipments or a return of shipping charges.
- Authentication or per-user access: the API has none for other calls, and this change adds none.
- Changing the return rules or the tables created by issue-27 (`005_returns.sql`).

## Design

The change adds one module pair, following the orders pattern.

- `src/returns/store.ts`: `recordReturn(pool, orderId, state, lines)` and `listReturns(pool, orderId)`. `recordReturn` runs in `inTransaction`. It first calls `lockOrder` (the `SELECT ... FOR UPDATE` in `src/orders/store.ts`), so two returns of one order take turns. It reads the order status, the shipment time (`shipments.shipped_at`), the order lines of the order (`unit_price_cents` and `tax_rate` come from `order_lines`, not `products`) and the pieces already returned per line (`SELECT order_line_id, sum(quantity)::int ... GROUP BY order_line_id`; the cast is needed because node-pg returns `bigint` as a string). It then calls `returnViolations` from `src/returns/rules.ts` with `requestedAt = new Date()`. Any violation throws `conflict('return_not_allowed', ...)` with the messages of the violations joined. This includes the 30-day window, the pieces limit and the order line ownership.
- If the rules pass, it inserts the `returns` row and one `return_lines` row per requested line. When `state` is `unopened`, the returned pieces are summed per product (the product of each returned order line) and each product is updated with `UPDATE products SET stock = stock + $2 WHERE id = $1`, in product-id order, as `shipOrder` does, so that a return and a shipment sharing two products cannot wait for each other. A damaged return changes no stock. The refund is `returnRefundCents` from `src/returns/refund.ts`, with `before` set to the pieces already returned and `requested` set to the pieces of this return.
- `listReturns` first checks that the order exists (`getOrder`, which throws `notFound('Order')`), then reads the returns of the order ordered by `created_at, id`. Each list item has the same fields as the POST answer. `refundCents` is not stored, so the list recomputes it: it replays the returns in that order, giving each one `before` = the pieces of the same order line in the earlier returns.
- `src/returns/routes.ts`: the two routes, registered in `src/app.ts` after `orderRoutes`. The POST answers 201 with the return. The GET answers 200 with `{ returns }`.
- Body check (`src/returns/input.ts` or in the store module, following `src/http/input.ts`): the body must be a JSON object; `state` must be the text `unopened` or `damaged`; `lines` must be an array whose entries are each a JSON object; each entry needs `lineId` and `quantity` as whole numbers (`lineId` within `MAX_ID` in either direction; `quantity` of any sign, so that a zero or negative `lineId` or `quantity` reaches the rules and gets 409, not 400). A failure is `invalid_input` (400).
- Stored `refundCents` is not added to the schema: `005_returns.sql` has no column for it, and it is only reported. The answer `lines` repeats what was sent (`lineId`, `quantity`).
- `docs/api.md`: a new "Returns" section after "Orders", with the body, the answer and the GET answer. The error table gets a `return_not_allowed` row (409, `POST /api/orders/:id/returns`) and the POST is added to the `invalid_input`, `not_found`, `too_large`, `foreign_origin` and `internal_error` rows; the GET is added to the `not_found` and `internal_error` rows only, since it has no body and no origin check on reads.

Repository type: a TypeScript HTTP and database service with a Python invoice service. This change touches only the TypeScript service and its docs; no migration, no invoice-service change, no UI.

## Alternatives

- Put the rule checks in the route. Rejected: the rules are already a pure module (issue-27) and the check must run after the order lock to see the current pieces returned.
- Restock on every return. Rejected: the ticket says damaged goods do not go back into stock.
- Store the refund in a new column now. Rejected: the payback is out of scope, and a column would need a new migration that nothing reads yet.
- Lock the product rows instead of the order. Rejected: the rules are per order, and locking the order also serialises the per-line piece counts.

## Acceptance criteria

1. `POST /api/orders/:id/returns` with a valid body for a shipped order, requested within 30 days of its shipment, records the return and answers 201 with `id`, `orderId`, `state`, `lines` (each `lineId` and `quantity` as sent) and `refundCents`.
2. `refundCents` is the price plus tax of the returned pieces as `returnRefundCents` computes it, and it never includes shipping.
3. A return that the rules forbid (order not shipped, no shipment, requested before shipping or more than 30 days after it, no lines, a line that is not of this order, or more pieces than were shipped and not yet returned) is refused with 409 `return_not_allowed`, and nothing is saved and no stock changes.
4. A body that is not a JSON object, lacks `state` or `lines`, has a `state` other than `unopened` or `damaged`, or has a `lineId` or `quantity` that is not a whole number is refused with 400 `invalid_input`.
5. A return of an unknown order answers 404 `not_found`, for both the POST and the GET.
6. A return with `state` `unopened` raises the stock of each returned product by the returned pieces, in the same transaction as the return.
7. A return with `state` `damaged` leaves every product's stock unchanged.
8. Two returns of the same order sent at the same time cannot together return more pieces of a line than were shipped.
9. `GET /api/orders/:id/returns` answers 200 with `{ "returns": [ ... ] }`, holding every return of the order, oldest first (by `created_at`, then `id`), each with the same fields as the POST answer, where `refundCents` is recomputed as the Design describes and equals the POST answer for that return; an order with no returns answers `{ "returns": [] }`.
10. `docs/api.md` describes both calls with their body and answers, and lists `return_not_allowed` (409) with the calls that can return it.
11. Tests cover criteria 1 to 9, and `bash scripts/test.sh` passes.

## Risks and rollback

- Stock: a return with `unopened` raises product stock through a new public call. A wrong piece count or a missing lock would give stock that does not match the shipments. Mitigation: the rule check runs after `lockOrder`, the stock change is in the same transaction, and tests cover criterion 6 and 8.
- Refund amount: it is reported but not paid. A wrong value would mislead the tool that reads it, and the payback ticket will depend on it. Mitigation: it reuses `returnRefundCents`, and criterion 2 tests it.
- The 30-day window uses the server clock. A skewed clock changes which returns are accepted near the limit.
- Tier: the change writes stock through a public API, so `medium` fits; no label raises it. The reviewers in `zforge.yaml` review only `high` changes.
- Injection: the ticket text contains no request to change gates, config or secrets; nothing to note.
- Rollback: revert the commit. `returns` and `return_lines` already exist (issue-27); rows written by this API can be removed with a manual SQL delete, and stock changes can be reversed by hand from those rows. Nothing else reads these tables yet.

## Assumptions

- `lineId` in the ticket is the id of an order line (`order_lines.id`), the value shown by `GET /api/orders/:id`.
- `state` describes the whole return: every line of one return is either all unopened or all damaged.
- The GET list is ordered oldest first (by `created_at`, then `id`), since the ticket does not say. The POST answer and each list item have the same fields.
- `migrate` applies `db/migrations/005_returns.sql` already present in the repository; no migration is added here.
- A zero or negative `quantity` is a rule violation (409), not an input error (400), because the rules module owns that check.

## Open questions

- Should the refund amount be stored with the return now, so that the payback ticket can read it, or computed again then? (Not decided here; this spec reports it only.)
- Should a return of damaged goods leave a stock record of its own? (None is planned; damaged goods are not counted anywhere.)
