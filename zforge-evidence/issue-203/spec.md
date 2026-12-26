# Show how many pieces an invoice covers (issue-203, #203)

## Problem
To check a parcel against its invoice, a person adds up the quantities on the invoice page by hand.

## Goals
The invoice page says how many pieces the invoice covers in all, to staff and to the customer who owns it.

## Non-goals
The printable invoice, the order page and the API. No change to the invoice service, the database or stored invoices.

## Design
`invoicePage` in `src/invoices/pages.ts` sums `quantity` over `order.lines`, the same list its table of products is built from. It renders one paragraph, `<p class="count">N pieces</p>` (the markup of the warehouse page's count), directly before the table's `div.table`, after the customer details list. A sum of one reads `1 piece`; every other sum reads `N pieces`.

The line is outside the `customerView` condition, so staff and customers see it. Access is unchanged: the route still checks the owner before reading the invoice.

The warehouse page (`src/warehouses/pages.ts`) already words a count this way. The invoice page repeats that one expression; a shared helper is not worth a change to the warehouse page.

The sum is not stored: it is computed when the page is rendered. Lines can be added to or removed from draft orders only, and only placed or shipped orders are invoiced, so the sum stays that of the invoiced lines.

Page tests match the whole paragraph and check that it comes before the table, because `1 piece` alone is also part of `1 pieces` and `11 pieces`. README and `docs/api.md` do not change.

## Alternatives
- A total row in the table's foot: rejected, the ticket asks for the line above the table.
- Summing in SQL or storing the count on the invoice: rejected, the page already has every line.
- A shared `pieces(n)` helper used by both pages: possible later; two uses do not need it now.

## Acceptance criteria
1. The invoice page shows exactly once, above its table of products, the sum of all quantities in the table as `N pieces`, for example `12 pieces` for lines of 5 and 7.
2. When the sum is one, the line reads `1 piece`, not `1 pieces`.
3. A customer who opens their own invoice sees the same line as staff.

## Risks and rollback
Low risk: a read-only addition to one page, with no data or API change. The table of products stays byte for byte as it is, so the golden copy test still applies. To roll back, revert the commit.

## Assumptions
- Returned pieces are not subtracted: the line counts what the invoice's table lists.
- Shipping is not a piece.
- The line is plain text with no label beyond the count, as in the ticket's example.

## Open questions
None.
