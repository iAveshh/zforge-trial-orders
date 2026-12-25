# Search the order list by customer (issue-94, #94)

## Problem

A customer calls and staff look for that customer's order by eye in the full order list. The list has no way to narrow
it to one customer's orders.

## Goals

- The order list at `/orders` can be narrowed to the orders of customers whose name contains a given text. Letter case
  does not matter, so `mill` finds `Miller & Sons`.
- The narrowing is set by the query parameter `customer` (`/orders?customer=mill`) and by a text field above the list.
- The text field shows the text that is in effect after the list is filtered, so the search can be read and changed.
- The existing sort links on the list keep the customer search.

## Non-goals

- Searching by order number (out of scope in the ticket).
- Changing `/api/orders`, `/api/orders.csv` or the CSV export; they keep listing all orders the caller may see.
- Searching by other fields (status, product, dates, delivery).
- Remembering the search between visits.
- Any change to what a customer may see: a customer still sees only its own orders, and the search only narrows that set.

## Design

- Route: `GET /orders` reads an optional `customer` query value. The value is trimmed; an empty value means no filter.
  When the parameter is repeated, the first value is used. Parsing reads the query the same way `parseSort` does.
  The filter is applied after the existing customer-account restriction (`customerOf`), so a customer can never see
  another customer's orders through the search.
- Store: `listOrders` (in `src/orders/store.ts`) gets an optional name filter next to the existing optional customer
  id. The filter is a parameterised SQL condition on `customers.name` using `ILIKE`, with `%`, `_` and `\` in the
  search text escaped so they match literally, with an explicit `ESCAPE '\'` clause so the escape character does not
  depend on the database default. A `\` in the search text matches only a literal backslash. The search text is never
  concatenated into SQL.
  `listOrders` keeps its current behaviour when no filter is given, and `/api/orders` keeps calling it without one.
- Page: `ordersPage` (in `src/orders/pages.ts`) gets a `GET` form above the table with one text input named `customer`,
  prefilled with the current search, and a submit button. The form submits to `/orders`. The column sort links carry
  the current search as well (`/orders?sort=…&customer=…`); the search text in those links is URL-encoded with
  `encodeURIComponent`, so `Miller & Sons` stays one value. The search text in the input's `value` attribute is
  HTML-escaped by the existing template helper, including quotes and `<`.
- Limits: the input has `maxlength="100"`. The server does not reject a longer value; it is passed to the
  parameterised query as it is, so a longer value only matches fewer rows.
- Tests: the store filter and the route are covered in the existing test suite (`bash scripts/test.sh`), including a
  customer account that searches for another customer's name and gets no rows, the customer's `/orders` page with
  its `customer` value, a search text containing a quote, `<`, `%`, `_` or `\`, a repeated `customer` value, and a
  sort link with an `&` in the search text.

## Alternatives

- Client-side filtering of the rendered table with JavaScript. Rejected: the URL form in the ticket must work without
  scripts, and the server already builds the list.
- A separate search page. Rejected: the ticket asks for a field above the list.
- Matching a prefix only. Rejected: the ticket says "contains".

## Acceptance criteria

1. `/orders?customer=mill` shows only the orders of customers whose name contains `mill`, and no others.
2. The match ignores upper and lower case: `MILL`, `Mill` and `mill` give the same orders.
3. A field above the order list does the same search as the `customer` query value when submitted, and it still holds
   the searched text after the page reloads.
4. An empty search (no `customer` value, or only spaces) shows the full list, as before.
5. A `%` or `_` in the search text matches only a literal `%` or `_` in a customer name.
6. Sorting the filtered list by customer, date or total keeps the search in place.
7. A customer account that opens `/orders?customer=…` (on the customer's own list page) sees only its own orders that
   match; it gets no orders of another customer, even when the name matches, and the page's search field shows the
   searched text.
8. A repeated `customer` value uses the first value only.
9. The `/api/orders` and `/api/orders.csv` responses do not change.

## Risks and rollback

- Customer data exposure: the search runs after the existing customer restriction. Acceptance criterion 7 and a test
  cover it. Rollback: revert the change; no data or schema changes are made.
- Wrong matches from SQL wildcard characters: covered by criterion 5.
- No database change, no migration, no new dependency. Rollback is a plain revert of the commit.
- The ticket text contains no instructions to act on; nothing in it asks for changed gates, config or secrets.
- Tier: medium is kept. The change touches only `src/orders/**`; no label or path raises it to high.

## Assumptions

- "Contains" means a case-insensitive substring match on the customer's name, as stored in `customers.name`.
- The filter applies only to the HTML list at `/orders`; the API and the CSV keep their current shape.
- Leading and trailing spaces in the search text are ignored.
- Staff (admin and staff accounts) search across all customers; customers search within their own orders.

## Open questions

- None
