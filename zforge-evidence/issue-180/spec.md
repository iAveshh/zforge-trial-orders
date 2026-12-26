# Show the ship date on the order page (issue-180, #180)

## Problem

The order page of a shipped order shows the carrier and the tracking code, but not the day the order was shipped. The day is already stored (`shipments.shipped_at`) and already loaded with the order (`order.shipment.shippedAt` in `src/orders/store.ts`); `orderPage` in `src/orders/pages.ts` does not print it.

## Goals

- The order page of a shipped order shows the day it was shipped.

## Non-goals

- The invoice, its page and its printed paper (excluded by the ticket).
- The order list, the CSV download, the shipping e-mail and the JSON API.
- Any change to how or when the ship time is stored.

## Design

Web application only; no database migration, no new query and no API change.

In `orderPage` (`src/orders/pages.ts`), the block shown when `order.shipment` exists gets one more entry, before Carrier: the title `Shipped` and the date of `order.shipment.shippedAt`. The date is formatted by the file's existing `day` helper, so it reads `YYYY-MM-DD` in UTC, like the Created date on the same page.

The block is shared by the staff view and the customer view, so a customer sees the date on their own order, as they already see the carrier and the tracking code.

Tests set the stored ship time to a fixed moment near midnight UTC, on another day than the order was created, and check the title and value together in both views, so that printing another date of the order cannot pass.

No API or contract change, so no feature flag, and no new logging.

## Alternatives

- Show the date and time: the ticket asks for the day only.
- Show it beside the Status line: the ticket asks for its own title, and the other shipment facts are already grouped together.

## Acceptance criteria

1. The order page of an order with a recorded shipment has an entry titled `Shipped` whose value is the UTC date of the shipment's stored ship time, as `YYYY-MM-DD`.
2. The customer view of such an order shows the same entry.
3. The order page of an order without a recorded shipment, whatever its status, has no entry titled `Shipped`.

## Risks and rollback

Low risk: one read-only entry on one page. A shipment made close to midnight local time shows the UTC day, which can differ from the local day; the other dates of the application behave the same way. The returns form of a shipped order already has a column headed `Shipped` (a quantity), so tests must look for the entry title and not for the word alone. Rollback is reverting the commit; no data changes.

## Assumptions

- "The date it was shipped" is the UTC day of the stored ship time, written like the other dates on the page.
- Customers may see the date, as they see the rest of the shipment.

## Open questions

None.
