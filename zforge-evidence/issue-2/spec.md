# Show the tax and the total on the order page (issue-2)

## Problem

The order page lists the lines and their unit prices, but not what the order costs in all. When a customer calls, the desk adds the amounts up by hand. The ticket asks for the amounts to be shown on the page itself.

## Goals

- The order page shows, below the lines, the net amount including the flat shipping charge, the tax and the total.
- The shown amounts equal, to the cent, the amounts on the invoice that is created for the same order.

## Non-goals

- The order list (`/orders`) is not changed; the ticket puts it out of scope.
- The invoice, its numbering, its print page and the invoice service (`invoice-service/`) are not changed.
- No new pricing rules: shipping stays at the flat 7.50 and tax stays per line from the stored tax rate.
- No change to the stored data; the amounts are computed when the page is shown.

## Design

- The totals come from the existing `orderTotals` function in `src/pricing/price.ts`, the one place that computes prices. The order page must not compute tax or shipping on its own.
- `orderPage` in `src/orders/pages.ts` receives the totals, and `GET /orders/:id` in `src/orders/routes.ts` computes them from `order.lines` with `orderTotals` and passes them in. The page does not call the invoice service, so it keeps working while the service is down.
- Below the lines table, the page shows a small summary list with five rows, in this order: `Lines` (the sum of the line net amounts), `Shipping` (7.50), `Net` (lines plus shipping), `Tax` and `Total`. Amounts are formatted with the existing `formatCents`.
- Equality with the invoice: `createInvoice` in `src/invoices/store.ts` calls `orderTotals` to compute the figures it checks against the invoice service's answer, and refuses to save the invoice when they differ. The order page calls the same `orderTotals`, so the numbers it shows are the ones any invoice created for the order must match. The page does not duplicate the arithmetic.
- An order with no lines shows the shipping charge only (net 7.50, tax 0.00, total 7.50), the same as `orderTotals` computes for it. This is a consequence of the existing function, not a new rule.
- Markup follows the existing order page (a `<div class="table">` with a `<table>` and `class="number"` cells) so the page keeps its look on narrow screens.
- Test plan: a unit test of the page in `test/orders.test.ts` (or a new file under `test/`) that places an order with a known line, reads the order page and checks the net, shipping, tax and total text; and a comparison with the invoice created for the same order, so the two are checked against each other.

## Alternatives

- Ask the invoice service for the totals on every page view. Rejected: it adds a network call to a read-only page and makes the page fail when the service is down.
- Store the totals on the order when it is placed. Rejected: the ticket does not ask for stored totals, and it adds a migration and a second copy of the arithmetic that could drift.
- Show the totals only for placed or shipped orders. Rejected for now: the ticket asks for what the customer will pay, and a draft already has a known total. Left as an open question below if the desk wants it.

## Acceptance criteria

1. Below the lines table, the order page shows the net amount including shipping, the tax and the total, each with a label. The summary also shows the Lines and Shipping rows that the net amount is made of, so the rows read lines, shipping, net, tax, total.
2. The net amount shown is the sum of the line net amounts (quantity times unit price) plus the flat shipping charge of 7.50.
3. The tax shown is the sum of the per-line taxes, each rounded half up to whole cents, as computed by `orderTotals`.
4. The total shown is the net amount plus the tax.
5. For a placed order, the net, tax and total shown on the order page are equal, to the cent, to the net, tax and total on the invoice created for that order.
6. The order page does not call the invoice service; it renders while the invoice service is unreachable.
7. The order list at `/orders` is unchanged.
8. The existing tests (`bash scripts/test.sh`) still pass, and the new test for the order page passes.

## Risks and rollback

- Risk: the page and the invoice could disagree if the invoice service's arithmetic changes. Mitigation: `createInvoice` already refuses a mismatch, and the test in acceptance criterion 5 compares the two.
- Risk: a long order makes the summary wide on narrow screens. Mitigation: use the existing table classes.
- Risk: the change is read-only and touches one page and one route; rollback is reverting the commit. No data migration.
- Repository type: this is a TypeScript web application with an invoice service in Python. The Python service and its tests are not touched. No infrastructure or deployment change.
- The ticket text contains no instructions aimed at zforge, the gates or the configuration; nothing to note.
- Risk tier: no `risk:high` label applies to this ticket, and the change is read-only (one page and one route). The tier in the run prompt is medium; the workflow's classifier makes the final call on the tier.

## Assumptions

- The amounts are shown in the same money format as the rest of the app (`formatCents`, for example `19.99`), without a currency symbol, as on the existing pages.
- "The net amount with shipping" means lines plus the flat shipping charge; the ticket's wording "net amount" is read as that sum.
- The labels are in English, as on the rest of the order page.
- Draft orders also show the amounts, since the ticket asks what the order costs and the total is known before placing.

## Open questions

- Should the amounts show on draft orders as well, or only once the order is placed? The spec assumes draft orders show them.
- Should the summary label the net amount "Net" or "Subtotal"? The spec uses "Net".
