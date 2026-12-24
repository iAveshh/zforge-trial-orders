# Show the invoice number on the order page (issue-9, #9)

## Problem

The order page shows a link "Invoice" that only says that an invoice exists. Customers on the phone ask for the invoice number, so staff open the invoice each time just to read it. The number should be visible on the order page.

## Goals

- On an order page whose order has an invoice, the invoice link shows the invoice number, for example `INV-2026-00001`.
- The link still goes to the same invoice page as before.

## Non-goals

- The order list (`/orders`) is out of scope, as the ticket says.
- No change to how invoice numbers are issued, to invoice totals, or to the invoice page itself.
- No change to the invoice service (`invoice-service/`).

## Design

Current behaviour: `getOrder` in `src/orders/store.ts` reads only the invoice id (`SELECT id FROM invoices WHERE order_id = $1`) and sets `invoiceId` on the `Order`. The order JSON responses (`POST /api/orders`, `POST /api/orders/:id/lines` and the place, cancel and ship actions, all in `src/orders/routes.ts`, documented in `docs/api.md` around line 49) return this `Order` object as-is, so `invoiceId` is part of the API. `GET /orders/:id` renders HTML with the same object and is not JSON. The only other caller that returns an order is the invoice page (`GET /invoices/:id` in `src/invoices/routes.ts`), which renders HTML and does not send the order JSON; the printable invoice (`src/invoices/store.ts`) uses the order internally. So the new field reaches the API only through the order routes. `src/orders/pages.ts` line 148 renders `<a href="/invoices/<id>">Invoice</a>` when `invoiceId` is not null.

Decision: the number is added to the shared order shape as a documented, additive field, so the page and the API use the same data.

- In `getOrder`, select the invoice number with the id (`SELECT id, number FROM invoices WHERE order_id = $1`, the column `invoices.number` is `NOT NULL UNIQUE`, see `db/migrations/003_invoicing.sql`) and add `invoiceNumber: string | null` to the `Order` interface next to `invoiceId`. It is `null` when there is no invoice, as `invoiceId` is.
- In `docs/api.md`, in the sentence about the order (around line 49, "its `invoiceId`"), document `invoiceNumber` too.
- In `src/orders/pages.ts`, render the link as `<a href="/invoices/${order.invoiceId}">Invoice ${order.invoiceNumber}</a>`. The `html` helper in `src/web/html.ts` escapes every interpolated value, so the number is escaped like the rest of the page. An order without an invoice renders nothing extra, as today.
- Update the existing assertion in `test/invoices.test.ts` (around line 125), which expects the link text to be exactly `Invoice`, so that it expects the number too.
- Add tests: an invoiced order's page contains the number in the link; an order without an invoice has no invoice link and no `invoiceNumber` (`null`) in its JSON.

No migration is needed: the number is already stored. No feature flag: the new field is additive, so existing API clients that ignore unknown fields are not affected.

Repository type: back-end with an API (see the `zforge-build` table). The API change is the additive `invoiceNumber` field, documented above. Migrations: none. Logging and monitoring: no change.

## Alternatives

- Show the number as a separate line (`<p>Invoice number: INV-…</p>`) next to the existing link. Rejected: it adds a second element for the same information; the ticket asks for the link to show the number.
- Keep the link text as only the number. Rejected for now: the word "Invoice" stays in the text, so the link still reads clearly on a phone. This is an assumption, see below.
- Keep the number out of the shared `Order` and look it up only in the page code, so the API stays unchanged. Rejected: the number is useful to API clients too, the change is additive, and `getOrder` already does the invoice lookup, so extending it keeps one query path.

## Acceptance criteria

1. On the order page of an order with an invoice, the link to the invoice shows the invoice number, for example `INV-2026-00001`.
2. The link still points to `/invoices/<invoice id>`.
3. On the order page of an order without an invoice, the page is the same as today: no invoice link and no invoice number is shown.
4. The order JSON responses (`POST /api/orders`, `POST /api/orders/:id/lines`, and the place, cancel and ship actions) gain the field `invoiceNumber` (the number, or `null` without an invoice); `docs/api.md` documents it. No other field of the order changes.
5. The order list page is unchanged.
6. `bash scripts/test.sh` and `npm run build` pass.

## Risks and rollback

- Risk: the new field changes the order JSON. It is additive, so clients that ignore unknown fields keep working; the risk is limited to clients that compare the whole object. Mitigation: documented in `docs/api.md`, and the tests check it.
- Risk: any other object literal of type `Order` would fail to compile when the field is added. The build and test run find these.
- Risk: the number is user-visible text from the database; the `html` helper escapes it.
- The ticket text contains no instructions to change zforge rules, gates or configuration; nothing in it was acted on.
- Rollback: revert the commit. No data changes, so no data rollback is needed; the API field disappears with the revert.
- Tier: the run tier is medium. The change touches one order page, one store function, one API field and tests; nothing here looks riskier than medium.

## Assumptions

- The link text is `Invoice INV-2026-00001` (the word "Invoice" stays, followed by the number). The ticket says the link "shows its number", which this satisfies.
- An invoice always has a number, because `invoices.number` is `NOT NULL`.
- The ticket's example number format is only an example; the page shows whatever number is stored.

## Open questions

- None that block the work. If the requester wants only the number as the link text, that is a one-line change in `src/orders/pages.ts` and its test.
