# Show the tax and the total on the order page (issue-2)

## Problem

The order page lists the lines and their unit prices, but not what the order costs. When a customer calls, the desk adds the amounts up by hand. The amounts should be shown on the page itself, for draft orders as well as placed ones, since customers ask what a draft costs on the phone.

## Goals

- The order page shows, below the lines, three amounts: the net amount with shipping, the tax and the total. The net amount is labelled "Net, with shipping", as on the invoice page.
- The shown amounts equal, to the cent, the amounts on the invoice created for the same order.
- The amounts show for draft orders as well as for placed orders.

## Non-goals

- The order list (`/orders`) is not changed; the ticket puts it out of scope.
- The invoice, its numbering, its print page and the invoice service (`invoice-service/`) are not changed.
- No extra rows for the line total or the shipping charge; the page shows only the three amounts asked for.
- No new pricing rules: shipping stays at the flat 7.50 and tax stays per line from the stored tax rate.
- No change to the stored data; the amounts are computed when the page is shown.

## Design

- The totals come from the existing `orderTotals` function in `src/pricing/price.ts`, the one place that computes prices. The order page must not compute tax or shipping on its own.
- `orderPage` in `src/orders/pages.ts` receives the totals, and `GET /orders/:id` in `src/orders/routes.ts` computes them from `order.lines` with `orderTotals` and passes them in. The page does not call the invoice service, so it keeps working while the service is down.
- Below the lines table, the page shows a small summary list (`<dl>`, as on the invoice page) with three entries in this order: `Net, with shipping` (the net amount of `orderTotals`, which includes the flat shipping charge), `Tax` and `Total`. Amounts are formatted with the existing `formatCents`.
- Equality with the invoice: `createInvoice` in `src/invoices/store.ts` calls `orderTotals` to compute the figures it checks against the invoice service's answer, and refuses to save the invoice when they differ. The order page calls the same `orderTotals`, so the numbers it shows are the ones any invoice created for the order must match. The page does not duplicate the arithmetic.
- An order with no lines shows the shipping charge only (net 7.50, tax 0.00, total 7.50), the same as `orderTotals` computes for it. This is a consequence of the existing function, not a new rule.
- Markup follows the existing order page (a `<div class="table">` with a `<table>` and `class="number"` cells) for the lines, so the page keeps its look on narrow screens.
- Test plan: add tests to the existing `test/orders.test.ts` (its helpers are in `test/helpers/orders.ts`) that place an order with a known line and read the order page in each of the four statuses (draft, placed, shipped, cancelled), checking the net, tax and total text; and a comparison with the invoice created for a placed order and for a shipped order, so the two are checked against each other. For AC7, add a separate `it` block in `test/invoice-service-down.test.ts` (outside the `it.each` rows, which assert 502 on the invoice routes), using the same unreachable-service setup as the "is down" row (`startFixedService` with no answer, from `test/helpers/invoice-service.ts`): with the service down, `GET /orders/:id` returns 200 and shows the three amounts.

## Alternatives

- Ask the invoice service for the totals on every page view. Rejected: it adds a network call to a read-only page and makes the page fail when the service is down.
- Store the totals on the order when it is placed. Rejected: the ticket does not ask for stored totals, and it adds a migration and a second copy of the arithmetic that could drift.
- Show the totals only for placed orders. Rejected: a customer asks what a draft costs, and a draft already has a known total.
- Show the lines and shipping rows above the net amount. Rejected: the page shows only the three amounts the customer pays.

## Acceptance criteria

1. Below the lines table, the order page shows three labelled amounts in this order: "Net, with shipping", "Tax" and "Total", for every order status. No other amount rows are shown.
2. The net amount shown is the sum of the line net amounts (quantity times unit price) plus the flat shipping charge of 7.50.
3. The tax shown is the sum of the per-line taxes, each rounded half up to whole cents, as computed by `orderTotals`.
4. The total shown is the net amount plus the tax.
5. The three amounts are shown for a draft, placed, shipped and cancelled order alike.
6. For an order that has an invoice (placed or shipped), the net, tax and total shown on the order page are equal, to the cent, to the net, tax and total on that invoice. This holds because `addLine` accepts lines only on drafts and `cancelOrder` refuses orders with an invoice, so the lines of an invoiced order do not change.
7. The order page does not call the invoice service; it renders while the invoice service is unreachable.
8. The order list at `/orders` is unchanged.
9. The existing tests (`bash scripts/test.sh`) still pass, and the new test for the order page passes.

## Risks and rollback

- Risk: the page and the invoice could disagree if the invoice service's arithmetic changes. Mitigation: `createInvoice` already refuses a mismatch, and the test in acceptance criterion 6 compares the two.
- Risk: a long order makes the summary wide on narrow screens. Mitigation: use the existing table classes.
- Risk: the change is read-only and touches one page and one route; rollback is reverting the commit. No data migration.
- Risk: showing amounts on draft orders shows figures before the order is placed; the amounts are the same figures the invoice would use, but a draft can change until it is placed. The page labels nothing as final.
- Repository type: this is a TypeScript web application with an invoice service in Python. The Python service and its tests are not touched. No infrastructure or deployment change.
- The ticket text contains no instructions aimed at zforge, the gates or the configuration; nothing to note.
- Risk tier: no `risk:high` label applies to this ticket, and the change is read-only (one page and one route). The tier in the run prompt is medium; the workflow's classifier makes the final call on the tier.

## Assumptions

- The amounts are shown in the same money format as the rest of the app (`formatCents`, for example `19.99`), without a currency symbol, as on the existing pages.
- "The net amount with shipping" means lines plus the flat shipping charge, labelled "Net, with shipping" as the invoice page labels it (`src/invoices/pages.ts`).
- The labels are in English, as on the rest of the order page.
- Draft orders show the amounts; the total of a draft is the total its invoice would have if it were placed now.
- Cancelled orders also show the amounts (the ones their lines produce), so the summary is the same on every status. The ticket does not ask to hide them; the desk can ask for a change in a revision.

## Open questions

None.
