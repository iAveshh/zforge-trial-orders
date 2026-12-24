# Agreed price on the invoice (issue-38, #38)

## Problem

Customers ask whether the invoice shows the price they agreed. Today an order line taken from a customer's price list (issue-35) is priced at the agreed price, but nothing on the invoice says so, and the normal price of the product is not kept on the line. The invoice page and the printable invoice show one unit price with no sign that it differs from the normal price.

## Goals

- A line priced from the customer's price list is marked on the invoice page and on the printable invoice with the text `Agreed price` and the normal price of the product at the time the line was added.
- Lines that are not agreed prices look exactly as they do today.
- Invoices made before this change do not change, in content or in amounts.

## Non-goals

- Discounts on the whole order (out of scope in the ticket).
- Changing how prices are chosen: the price-list rule of issue-35 stays as it is.
- Changing totals, tax or shipping; the invoice service keeps computing them as it does now.
- Re-labelling lines of orders that already exist; they carry no normal price and are not marked.
- The order page, the order CSV export and the payment flow: they are not changed.

## Design

Store the facts on the line when it is added, so the invoice can show them later without changing:

- Migration `db/migrations/009_agreed_prices.sql` (the next free number after 008; forward only): `ALTER TABLE order_lines ADD COLUMN agreed_price boolean NOT NULL DEFAULT false, ADD COLUMN normal_price_cents integer, ADD CONSTRAINT order_lines_agreed_has_normal CHECK (NOT agreed_price OR normal_price_cents IS NOT NULL);`. Existing rows get `false` and `NULL`, so they are not marked. Adding a column with a constant default does not rewrite the table; the CHECK is added as `NOT VALID` and then validated, so the lock is short.
- `src/orders/store.ts` `addLine`: in the same single statement that prices the line, set `agreed_price` to whether a price-list row was found, and `normal_price_cents` to the product's `price_cents` when it was found, else `NULL`. The unit price rule is unchanged. `listLines` (and the other order-line reads that feed `OrderLine`) select the two columns and map them to `agreedPrice` and `normalPriceCents`.
- `src/invoices/store.ts` `serviceRequest` and `src/invoices/service.ts` `InvoiceRequest`: each line sent to the invoice service carries `agreed_price` (boolean) and `normal_price_cents` (number or null).
- `invoice-service/server.py` `read_invoice`: copies `agreed_price` and `normal_price_cents` into each checked line. `agreed_price` defaults to false and must be a boolean; `normal_price_cents` defaults to null and must be a whole number when present (`bool` is refused, as for other numbers). Requests without these keys are read as before.
- `invoice-service/render.py` `render_invoice`: for an agreed line, the product cell gets a second line of text, `Agreed price, normal price {amount}`, where `{amount}` is formatted by the existing `amount()` helper (for example `Agreed price, normal price 12.50`). The text is escaped as the other cells are. The `cells()` helper is unchanged; the extra text is added in the product cell only.
- `src/invoices/pages.ts` `invoicePage`: for an agreed line, the product cell gets the same text, with the amount from `formatCents` (the same format as the page's amounts). The Unit price and Net cells are unchanged.
- `docs/api.md`: the invoice-service request section lists the two new line fields, and the order-line section lists the two new order-line fields.

No invoice table changes: the printable invoice is rendered from the order lines, and the lines of an order that has an invoice cannot change (an invoiced order cannot be cancelled and its lines are not editable once placed), so the stored facts are enough.

Tests: a migration test that the new columns and the CHECK exist and that existing rows read as `false` and `NULL`; order-line tests that an agreed line stores the normal price and a non-agreed line stores none; invoice page and printable invoice tests for an agreed line and a non-agreed line; invoice-service tests (`invoice-service/test_server.py`) that the label renders for an agreed line, that a request without the new keys renders as before, and that a non-boolean `agreed_price` is refused.

## Alternatives

- Keep the normal price in a separate table keyed by product and date: rejected, because the price of that time should be read from the line it belongs to, and a history table adds joins for one fact.
- Snapshot the normal price on the invoice at creation: rejected for now, because the lines of an invoiced order do not change, so the line already holds the same facts.
- Derive "agreed" by comparing the line price with the product's current price: rejected, because later product price changes would then change old invoices.

## Acceptance criteria

1. Adding a line to a draft order for a customer whose price list has the product stores the agreed price as the line's `unit_price_cents`, sets `agreed_price` to true and stores the product's `price_cents` at that time as `normal_price_cents`.
2. Adding a line for a customer with no price list, or for a product not on the customer's price list, stores `agreed_price` false and `normal_price_cents` NULL.
3. Order lines that exist before migration 009 read back with `agreed_price` false and `normal_price_cents` NULL.
4. After a product's `price_cents` or a `price_list_prices` row changes, reading an existing line back gives the same `agreed_price`, `normal_price_cents` and `unit_price_cents` as before the change.
5. The invoice page shows the text `Agreed price, normal price` followed by the stored normal price, formatted with two decimals, in the product cell of each agreed line.
6. The printable invoice shows the text `Agreed price, normal price` followed by the stored normal price, formatted with two decimals, in the product cell of each agreed line.
7. In the invoice page and the printable invoice, the cells of lines that are not agreed hold the same text as before this change; a golden copy of the HTML of a fixed order, taken before the change, matches after it.
8. The printable invoice of an order whose lines all predate migration 009 is byte-for-byte the same as before this change (golden copy as in 7).
9. For every order, the net, tax and total amounts on the invoice page, on the printable invoice and in the invoices table equal the values stored before this change (the existing invoice tests keep passing unchanged).
10. The invoice service accepts a request whose lines have no `agreed_price` or `normal_price_cents` and renders it as before; it refuses `agreed_price` values that are not booleans and `normal_price_cents` values that are not whole numbers, with the existing 400 `invalid_input` reply.

## Risks and rollback

- Risk: the invoice-service request gains two optional fields. Mitigation: the service reads them as optional and the app and the service ship together. Rollback: revert the code; the new columns stay in place, unused.
- Risk: the migration changes `order_lines` on a live table. Mitigation: the column with a constant default is added without a table rewrite, and the CHECK is added `NOT VALID` and validated separately. Rollback: forward only (the runner has no down step, as in migration 008); the columns stay, and the code that reads them is reverted.
- Risk: an agreed line whose list price equals the normal price shows the label. This is intended (see Assumptions); hiding it would be a one-line change in the `addLine` rule.
- Risk: the ticket text contains no instructions to act on; nothing in it asks to change gates, config or secrets.
- Repository type: a service application with a Python invoice service, a Postgres database and HTML pages. The design covers the database migration, the invoice-service API contract, and the rendering on both pages.

## Assumptions

- "Agreed price" means a line whose price came from the customer's price list when the line was added. A list price equal to the normal price still counts as agreed.
- "The normal price of that time" means the product's `price_cents` when the line was added, not when the invoice is printed.
- The label is a second line of text in the product cell, after the product code and name: `Agreed price, normal price 12.50`.
- Invoices made before this change are those whose order lines predate migration 009; their content does not change.
- The tier stays medium: the change touches one migration and two rendering paths, not payments or the deploy.

## Open questions

- Should an agreed line whose list price equals the normal price show the label? The spec assumes yes; the requester may say otherwise in a comment.
