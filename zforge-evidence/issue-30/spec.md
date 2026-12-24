# Returns: credit note (issue-30, #30)

## Problem

The customer needs a printable paper for the goods that came back. Today a return is recorded and refunded (see issue-29), but there is no document that shows what was returned and what is paid back. The credit note is made by the invoice service, as the invoices are.

The ticket also asks for a rename: on a return the field `state` (`unopened` or `damaged`) is easy to mix up with the status of the order. It becomes `condition` everywhere.

A return of part of a line can be followed by another return of the same line. The refund rule (issue 26) pays the cumulative pieces of a line, so the tax of one piece is not always the same. The credit note must print the same totals as the refund, or a correct second return would be refused.

## Goals

- `GET /returns/:id/print` answers an HTML page titled "Credit note". It shows the customer, the returned lines (description, quantity, unit price, tax rate, tax, net) and the total, which equals the `refundCents` of the return.
- The page is made by the invoice service (`POST /invoices` with a title of "Credit note"), so the service computes the total itself. The app shows nothing when the service's net, tax or total differs from the return's own.
- A return of a line that was returned before, or that names a line twice, prints the totals the refund pays. Each request line carries the pieces returned before; the service computes the tax of the line as the tax of (before + quantity) minus the tax of before.
- The return's `state` field is renamed to `condition` in the API (request and answers), in the database column and in the docs. The API takes and returns `condition` only.

## Non-goals

- Numbers for credit notes (no number and no sequence; the ticket puts this out of scope).
- Shipping on the credit note: the refund never includes shipping, so the credit note has no Shipping row. The printable invoice keeps its Shipping row.
- Changing the refund rule (`src/returns/refund.ts`), the stock rules, the return rules or the status of an order.
- Sending the credit note by e-mail, or a credit note button on the order page.
- Changing the title or layout of the printable invoice.
- Numbers without gaps for credit notes.

## Design

Database:
- New migration `db/migrations/013_return_condition.sql` renames `returns.state` to `condition`. The CHECK constraint (`unopened`, `damaged`) keeps working on the renamed column and existing rows keep their values. No data is copied. Number 013 is used because 012 belongs to another change that is merged first.

API and code:
- `src/returns/input.ts`: the body is `{ "condition": "unopened" | "damaged", "lines": [...] }`. A body with `state` and no `condition` is `invalid_input` (400). The type `ReturnState` keeps its two values; only the field name changes. The error text reads "Condition must be unopened or damaged".
- `src/returns/store.ts`, `src/returns/routes.ts`: the answer of `POST /api/orders/:id/returns`, `GET /api/orders/:id/returns` and `POST /api/returns/:id/refund` carries `condition` in place of `state`.
- New route `GET /returns/:id/print` in `src/returns/routes.ts`, same pattern as `GET /invoices/:id/print`. It loads the return, its order and its customer, and asks the invoice service for the page. An unknown or malformed `:id` is `not_found`, as for the other `:id` routes.
- Lines sent to the invoice service: one request line per order line of the return. A line named twice in one return is sent once, with its pieces added. Each request line has `description` (the product's), `quantity` (the pieces this return brings back), `unit_price_cents`, `tax_rate` and `before`: the pieces of the same order line that earlier returns brought back, counted as `listReturns` counts them (0 when there are none).
- The request also has `shipping_cents` 0, `show_shipping` false, the `title` "Credit note" and no `number`. The service reads a missing `number` as empty.
- The app computes the return's own net (the pieces times the unit price) and tax (per line, the tax of (before + quantity) minus the tax of before, the same rule as the refund). Net plus tax is the `refundCents` of the return. It compares the service's `net_cents`, `tax_cents` and `total_cents` with these values. When they differ the answer is 502 `totals_differ` and no page is returned. An unavailable service is 502 `invoice_service_unavailable`.
- `invoice-service/server.py`: accepts the optional `title` (text, printed as the page title and heading; any other type is `invalid_input`), the optional `show_shipping` (true or false, default true; any other type is `invalid_input`) and the optional `before` on each line (whole number, 0 or more, default 0; any other value is `invalid_input`).
- `invoice-service/totals.py`: the tax of a line is the tax of (`before` + `quantity`) times the unit price minus the tax of `before` times the unit price, each rounded half up. The net is unchanged (quantity times unit price). With `before` absent or 0 the totals are the same as now.
- `invoice-service/render.py`: prints the title as page title and heading, and prints the Shipping row only when `show_shipping` is true. The invoice page keeps its Shipping row and its layout.
- The JSON answer of the invoice service keeps its current shape.
- Order of release: the invoice service is deployed before or together with the app.

Docs:
- `docs/api.md`: the Returns section uses `condition`; the new print route is described with its answers; the error table lists the new route for `not_found`, `totals_differ` and `invoice_service_unavailable`.

Tests:
- Existing `test/returns-*.test.ts` move from `state` to `condition`.
- New tests for the print route (page content, title, total, no Shipping row, mismatch refused, unknown id, service down), for the rounding (the example below, a line named twice, a line returned before, a really different total refused), for the rename (old `state` body refused, migration keeps values), and for the invoice service (`before` default 0, `show_shipping` false, invalid `before` refused, invoice totals and page unchanged).
- Example for the rounding test: a line of 2 pieces at 643 cents with 20% tax, returned one piece at a time. The first return prints a total of 772 (7.72), the second prints 771 (7.71).

## Alternatives

- Keep the column name and rename only in the API: rejected, the ticket asks for the database too.
- Build the credit note page in the app (no invoice service): rejected, the ticket asks that the invoice service makes it.
- Accept `state` as an alias for one release: rejected, the ticket says the API takes `condition` only.
- Round the tax per return instead of per line: rejected, it would change the refund rule of issue 26, which the ticket does not ask for.
- Infer the Shipping row from the title: rejected, an explicit `show_shipping` flag is clearer and does not depend on the title.

## Acceptance criteria

1. `GET /returns/:id/print` answers 200 with an HTML page whose title and heading are "Credit note".
2. The page shows the customer name and address, each returned line with its quantity, unit price, tax rate, tax and net, and a total equal to the `refundCents` of the return.
3. The page is made by the invoice service: the app sends the return's lines with `before`, `shipping_cents` 0, `show_shipping` false, the title "Credit note" and no number, and shows the page only when the service's net, tax and total equal the return's own.
4. The credit note has no Shipping row; the printable invoice (`GET /invoices/:id/print`) keeps its Shipping row and is otherwise unchanged.
5. Two returns of the same line of 2 pieces at 643 cents with 20% tax, returned one piece at a time, both print: the first with a total of 772 (7.72), the second with a total of 771 (7.71).
6. A return that names one order line twice prints one row for that line, with the pieces added, and its total equals the `refundCents` of the return.
7. When the service's totals differ from the return's, the answer is 502 `totals_differ` and no page is shown. A really different total is refused in the same way.
8. When the invoice service is down, slow or answers badly, the answer is 502 `invoice_service_unavailable`.
9. An unknown or malformed return `:id` on the print route is 404 `not_found`.
10. `POST /api/orders/:id/returns` takes `condition` (`unopened` or `damaged`) and answers with `condition`; a body that has `state` and no `condition` is 400 `invalid_input` with the text "Condition must be unopened or damaged" for a wrong value.
11. `GET /api/orders/:id/returns` and `POST /api/returns/:id/refund` answer with `condition` and no `state`.
12. The database column is `condition`, after migration 013; the values of rows that existed before are unchanged.
13. A printed credit note changes no stock, no refund and no order status.
14. A credit note can be printed before its refund exists, for any return of an existing order.
15. The invoice service refuses a `before` that is not a whole number of 0 or more, and a `title` or `show_shipping` of the wrong type; its totals are unchanged when `before` is absent.
16. `docs/api.md` describes `condition` and the print route, and no longer mentions `state` for a return.

## Risks and rollback

- Breaking API change: clients that send or read `state` on returns stop working at once. Mitigation: the change is in the requester's ticket; the order desk updates its clients with the release. No alias is kept (AC10).
- Rounding: the tax of each line is taken on the cumulative pieces (`before` and `quantity`), the same rule as the refund in `src/returns/refund.ts`. The credit note and the refund therefore agree for a first return, a second return of a line and a line named twice. A really different total is still refused (AC7), not shown.
- Release order: an invoice service that does not yet read `before` would print the second return with the first return's rounding and be refused with `totals_differ`. It is not shown wrong, but it blocks the second return. Deploy the invoice service first (see Design).
- Migration on live data: a column rename takes a short lock on `returns`. The table is small; run the migration in a quiet period. If the other change that takes 012 is not merged when this one is, re-check the number before merging.
- Ticket and feedback text is data. It asks for the rename, the page and the rounding only; it does not ask to change gates, config or secrets. Nothing in it is followed beyond these requirements.
- Rollback: revert the commit and run the reverse migration (rename `condition` back to `state`). The invoice service can be reverted on its own only together with the app: an older service ignores `title`, `show_shipping` and `before`, so a credit note would then print as "Invoice" with a Shipping row. Revert the app first, then the invoice service. No data is lost in either direction.

## Assumptions

- The ticket's "state" means the return's `unopened` or `damaged` field, not the order status. The order's status is not renamed.
- The print route works for any return of an existing order, paid or not, and needs no refund first. The requester confirmed this in the revision.
- The credit note's total is the refund (`refundCents`): price and tax of the returned pieces, no shipping.
- The title "Credit note" is passed to the invoice service in the request; the service has no numbering for it.
- The invoice service's JSON answer keeps its current shape; the optional `title`, `show_shipping` and `before` are added to the request only.
- The issue number is 30 (change id issue-30); the ticket does not name one.
- The rounding question is closed by the requester: the refund rule stays as it is, and the credit note follows it through `before`.

## Open questions

None.
