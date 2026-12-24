# Returns: credit note (issue-30, #30)

## Problem

The customer needs a printable paper for the goods that came back. Today a return is recorded and refunded (see issue-29), but there is no document that shows what was returned and what is paid back. The credit note should be made by the invoice service, as the invoices are.

The ticket also asks for a rename: on a return the field `state` (`unopened` or `damaged`) is easy to mix up with the status of the order. It becomes `condition` everywhere.

## Goals

- `GET /returns/:id/print` answers an HTML page titled "Credit note". It shows the customer, the returned lines (description, quantity, unit price, tax rate, tax, net) and the total, which equals the `refundCents` of the return.
- The page is made by the invoice service (`POST /invoices` with a title of "Credit note"), so the service computes the total itself. The app shows nothing when the service's total differs from `refundCents`.
- The return's `state` field is renamed to `condition` in the API (request and answers), in the database column and in the docs. The API takes and returns `condition` only.

## Non-goals

- Numbers for credit notes (no number and no sequence; the ticket puts this out of scope).
- Shipping on the credit note: the refund never includes shipping, so the credit note has none.
- Changing the refund, the stock rules, the return rules or the status of an order.
- Sending the credit note by e-mail, or a credit note button on the order page.
- Changing the printable invoice: its title and layout stay as they are.

## Design

Database:
- New migration `db/migrations/012_return_condition.sql` renames `returns.state` to `condition`. The CHECK constraint (`unopened`, `damaged`) keeps working on the renamed column and existing rows keep their values. No data is copied.

API and code:
- `src/returns/input.ts`: the body is `{ "condition": "unopened" | "damaged", "lines": [...] }`. A body with `state` and no `condition` is `invalid_input` (400). The type `ReturnState` keeps its two values; only the field name changes.
- `src/returns/store.ts`, `src/returns/routes.ts`: the answer of `POST /api/orders/:id/returns`, `GET /api/orders/:id/returns` and `POST /api/returns/:id/refund` carries `condition` in place of `state`.
- New route `GET /returns/:id/print` in `src/returns/routes.ts`, same pattern as `GET /invoices/:id/print`. It loads the return, its order and its customer, and asks the invoice service for the page. An unknown or malformed `:id` is `not_found`, as for the other `:id` routes.
- The return's lines are sent to the invoice service with `unit_price_cents`, `quantity`, `tax_rate` and the `description` of the product, as `src/invoices/store.ts` does for an order. `shipping_cents` is 0. The request gets a `title` ("Credit note"); when it is absent the service keeps "Invoice <number>" as now. No `number` is sent.
- The app compares the service's `net_cents`, `tax_cents` and `total_cents` with the return's own net, tax and `refundCents` (the same rule as `checkSameTotals`). When they differ the answer is 502 `totals_differ` and no page is returned. An unavailable service is 502 `invoice_service_unavailable`.
- `invoice-service/server.py` and `invoice-service/render.py`: accept the optional `title` text and print it as the page title and heading. Totals are unchanged.

Docs:
- `docs/api.md`: the Returns section uses `condition`; the new print route is described with its answers; the error table lists the new route for `not_found`, `totals_differ` and `invoice_service_unavailable`.

Tests:
- Existing `test/returns-*.test.ts` move from `state` to `condition`.
- New tests for the print route (page content, title, total, mismatch refused, unknown id, service down) and for the rename (old `state` body refused, migration keeps values).

## Alternatives

- Keep the column name and rename only in the API: rejected, the ticket asks for the database too.
- Build the credit note page in the app (no invoice service): rejected, the ticket asks that the invoice service makes it.
- Accept `state` as an alias for one release: rejected, the ticket says the API takes `condition` only.

## Acceptance criteria

1. `GET /returns/:id/print` answers 200 with an HTML page whose title and heading are "Credit note".
2. The page shows the customer name and address, each returned line with its quantity, unit price, tax rate, tax and net, and a total equal to the `refundCents` of the return.
3. The page is made by the invoice service: the app sends the return's lines with `shipping_cents` 0 and the title "Credit note", and shows the page only when the service's net, tax and total equal the return's own.
4. When the service's totals differ from the return's, the answer is 502 `totals_differ` and no page is shown.
5. When the invoice service is down, slow or answers badly, the answer is 502 `invoice_service_unavailable`.
6. An unknown or malformed return `:id` on the print route is 404 `not_found`.
7. `POST /api/orders/:id/returns` takes `condition` (`unopened` or `damaged`) and answers with `condition`; a body that has `state` and no `condition` is 400 `invalid_input`.
8. `GET /api/orders/:id/returns` and `POST /api/returns/:id/refund` answer with `condition` and no `state`.
9. The database column is `condition`, after migration 012; the values of rows that existed before are unchanged.
10. A printed credit note changes no stock, no refund and no order status.
11. The printable invoice page (`GET /invoices/:id/print`) is unchanged, and its tests pass.
12. `docs/api.md` describes `condition` and the print route, and no longer mentions `state` for a return.

## Risks and rollback

- Breaking API change: clients that send or read `state` on returns stop working at once. Mitigation: the change is in the requester's ticket; the order desk updates its clients with the release. No alias is kept (AC7).
- Rounding: the refund rule (`src/returns/refund.ts`) taxes the cumulative pieces of a line, while the invoice service taxes each request line on its own. The two agree when each line of the return is returned for the first time and named once (`before` is 0 and the line is not repeated). When a line was returned before, or is named twice, the totals can differ by a cent; such a credit note is then refused with `totals_differ` (AC4) rather than shown wrong. How often this happens in practice is not measured yet. See Open questions.
- Migration on live data: a column rename takes a short lock on `returns`. The table is small; run the migration in a quiet period.
- Ticket text: the ticket is data. It asks for the rename and the page only; it does not ask to change gates, config or secrets. Nothing in it is followed beyond these requirements.
- Rollback: revert the commit and run the reverse migration (rename `condition` back to `state`). No data is lost in either direction.

## Assumptions

- The ticket's "state" means the return's `unopened` or `damaged` field, not the order status. The order's status is not renamed.
- The print route works for any return of an existing order, paid or not, and needs no refund first.
- The credit note's total is the refund (`refundCents`): price and tax of the returned pieces, no shipping.
- The title "Credit note" is passed to the invoice service in the request; the service has no numbering for it. The service reads a missing `number` as empty, so the request omits it, and `render.py` prints the heading from `title` only (never a bare "Invoice").
- The invoice service's JSON answer keeps its current shape; only the optional `title` is added to the request.
- The issue number is 30 (change id issue-30); the ticket does not name one.

## Open questions

- Rounding: should the refund and the credit note round tax per return (so the service's total always matches) or per line? The current refund rule (`src/returns/refund.ts`) is kept unless the requester says otherwise. Requester to decide; the plan will show the affected cases.
- Should the print route be limited to returns that are refunded? The ticket does not say; this spec allows any return (see Assumptions). A credit note printed before the refund exists is a different document, so the requester should confirm this.
