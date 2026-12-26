# Show the delivery address on the invoice (issue-158, #158)

## Problem

The invoice page (`/invoices/:id`) shows only the customer's name. To check where the goods go, staff have to open the customers page.

## Goals

- The invoice page shows the customer's full address below the name.

## Non-goals

- The printed invoice (`/invoices/:id/print`), which has the address already, and the invoice service.
- Storing a separate delivery address, or a copy of the address on the order or invoice.
- Changes to the database, the JSON API, the order page or the customers page.
- Adding the order's delivery note to the invoice page.

## Design

- In `src/invoices/pages.ts`, the existing `<dd>` under "Customer" shows the name and then each part of the address on its own line, separated by `<br>`.
- The lines come from the existing `customerLines(customer)` in `src/invoices/store.ts`, which the printed invoice already uses: name, address line 1, address line 2, city and postcode, country. It drops empty values, so an empty second line leaves no gap, and the page and the print show the same address.
- Each line is rendered through the `html` template, so it is escaped. Only the `<br>` elements are markup, so they are made with `html` while mapping the lines; a joined string of `<br>` would be escaped and shown as text.
- The route already loads the customer, so there is no new query. The heading "Customer" stays.
- Tests in `test/invoices.test.ts`, written first: a customer with a second address line, one without it, and one with characters that need escaping.
- A test in `test/access-pages.test.ts`, where a signed-in customer already opens their own invoice, checks that the address is shown. The refusal of another customer's invoice is covered by `test/access-ownership.test.ts`, which must stay green.

## Alternatives

- Join the address with commas on one line, as the customers page does. Not chosen: the lines of the printed invoice are easier to check.
- A separate "Delivery address" entry in the list. Not chosen: the ticket asks for the address below the name.

## Acceptance criteria

1. The invoice page of a customer with a second address line shows, in this order and on separate lines: name, address line 1, address line 2, city followed by postcode, country.
2. When the second address line is empty, city and postcode follow address line 1 directly: the parts are joined by exactly one `<br>` each, with none before the first or after the last.
3. HTML characters in the name or the address are shown as text, not interpreted as markup.
4. A signed-in customer sees the address on their own invoice page; access to another customer's invoice is refused as before.

## Risks and rollback

- The page shows the customer's address as it is now, not as it was when the invoice was issued. The printed invoice does the same today.
- Personal data: the page is limited to those who may already open the invoice, and the printed invoice already shows the same address to them.
- No migration and no API change. Rollback is reverting the commit.
- Medium tier fits: a display change on one page.

## Assumptions

- The delivery address is the customer's address: a customer has one address, and the ticket asks for "the full address of the customer".
- Criteria 3 and 4 are not in the ticket; they state safeguards that the change must keep.

## Open questions

None
