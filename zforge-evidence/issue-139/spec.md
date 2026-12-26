# Show the orders download as a button (issue-139, #139)

## Problem

The requester needs all orders in a table for the tax adviser and copies them from the orders page by hand.

The file already exists: the orders page has a small text link, "Download CSV", to `GET /api/orders.csv`, with one row per order giving order number, customer, status, created date, delivery date and total. The product owner has answered that this file opens fine in Excel, with separate columns. What is missing is a button: the plain text link next to "New order" is easy to miss.

## Goals

- The orders page offers the download of all orders as a button in place of the text link.

## Non-goals

- Any change to the file, including adding a byte order mark (the product owner asked to leave it as it is).
- A page for the tax adviser.
- New columns, an `.xlsx` file, a second export, or filtering the export by the list's search, status or page.

## Design

Application repository (web page). No database migration, no new dependency, no new setting, no API change.

- **Button.** In `ordersPage` (`src/orders/pages.ts`) the "Download CSV" link gets a class that gives it the look of a button, styled in `src/web/layout.ts`. It keeps its text and target. It stays an `<a href="/api/orders.csv">` and does not become a `<form>` with a `<button>`, so a customer's list keeps its single form and button.
- **Unchanged.** The route, the response body and headers, access (admin and staff get every order, a customer account only its own), the "New order" link and the API documentation.

## Alternatives

- **A real `<button>` in a GET form.** Also meets the request, but adds a second form to the orders list, which a customer account's page is currently tested not to have. Not chosen.
- **Keep the text link.** Rejected: the product owner asks for a button in its place.
- **Add a byte order mark to the file.** Proposed in the earlier draft; dropped on the product owner's answer.

## Acceptance criteria

1. The orders page, for admin, staff and customer accounts, shows exactly one link to `/api/orders.csv`, with the text "Download CSV".
2. That link has a class whose rule in the page stylesheet gives it a border, padding and a background, like a button.
3. A customer account's orders page still has exactly one `<form>` element and one `<button>` element, those of the customer search.
4. The downloaded file has the header line `order,customer,status,created,delivery,total` and one row for every order the account may see, regardless of the list's page, search or status filter.
5. A customer account's file has only that customer's orders.
6. The response keeps `content-type: text/csv; charset=utf-8` and `content-disposition: attachment; filename="orders.csv"`.
7. The body of `GET /api/orders.csv` is the same as before this change: its raw bytes start with `order,` and not with a byte order mark (`EF BB BF`).

## Risks and rollback

- The control looks like a button but is a link: it is activated with Enter, not with the space bar.
- The file stays without a byte order mark. Some Excel setups then show accented letters in customer names wrongly; the product owner reports that the present file opens fine and asked to leave it.
- Tier: medium fits; only the look of one link changes.
- Rollback: revert the pull request; no data is affected.

## Assumptions

- A link that looks like a button meets "a button in place of the link".
- "All orders" means every order the signed-in account may see, whatever the list currently shows, as the download does today.
- "Dates" in the ticket means the created and delivery dates already in the file.

## Open questions

None
