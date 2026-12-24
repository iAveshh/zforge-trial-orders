# Show the tax and the total on the order page

## Why

The order page lists the lines but not what the order costs. When a customer calls, the desk adds the amounts up by hand. This change shows the net amount with shipping, the tax and the total on the order page, for every order status, using the same arithmetic as the invoice.

## What changed

Planned, not built yet:

- The order page (`GET /orders/:id`) computes the totals with the existing `orderTotals` function and shows three amounts below the lines: net with shipping, tax and total.
- No change to the invoice, the invoice service, the order list or stored data.

## How verified

Not built yet. The plan is to add a test that places an order with a known line, reads the order page in each of the four statuses (draft, placed, shipped, cancelled) and checks the three amounts, and to compare them with the invoice created for a placed order and for a shipped order. The order page is also checked to render with the invoice service down (`test/invoice-service-down.test.ts`). The full test command runs before the change is handed to a human.

## Risk and rollback

Read-only change to one page and one route. Rollback is reverting the commit; no data migration.

## Out of scope

- The order list.
- The invoice service and the invoice pages.
