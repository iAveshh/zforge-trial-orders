# Show the order list in pages of 50 (issue-91, #91)

## Problem

The order list at `/orders` gets longer each week and opens slowly. Every order is rendered on one page, so the page grows with the number of orders.

## Goals

1. The HTML order list at `/orders` shows at most 50 orders per page.
2. The page is chosen with a `page` query parameter: `/orders?page=2` shows orders 51 to 100 of the list in the same sort order.
3. Below the table, a link goes to the next page and a link goes to the previous page, each only where that page exists.
4. Each paging link keeps every other query parameter of the current address and changes only `page`.
5. A customer's list is paged the same way and still holds only that customer's orders.

## Non-goals

- The JSON API (`/api/orders`) and the CSV export (`/api/orders.csv`) keep returning all orders, unchanged.
- No change to the order page, the order actions, the sort keys or the order totals.
- No change to the database schema. No new index is added.
- Reading less from the database (paging in SQL) is not part of this change; this change limits the rows rendered and sent. See Design and Assumptions.

## Design

The change is in `src/orders/` and the list page only.

- **Parsing.** A new pure function `parsePage` in `src/orders/paging.ts` reads the `page` query value. A missing `page` means page 1. A value that matches `/^[1-9][0-9]*$/` and is a safe integer is that page. Any other value (`0`, `01`, `+2`, `2.0`, `1e2`, text, or the parameter given more than once) is a page that does not exist. Unlike `parseSort`, a repeated `page` is not ignored; it is a page that does not exist.
- **Order of work.** The route keeps loading the full list and its lines as it does today, sorts the rows with `sortOrders` as today, and only then takes the slice of 50 for the page. Sorting first keeps the sort order of the whole list, so page 2 continues page 1 under every sort key, including `total`, which is computed in memory.
- **Page count.** The last page is `ceil(count / 50)`, where `count` is the number of rows after the customer filter. An empty list has a last page of 1.
- **Rendering.** `ordersPage` takes the slice of rows and a paging object: the current page, the last page, and the current query parameters. The links are built from the current query parameters with only `page` replaced (or removed for page 1), so `sort` is kept and any other parameter is kept too. It renders:
  - a "Next" link to `page + 1` when `page + 1` is at most the last page;
  - a "Previous" link to `page - 1` when `page - 1` is at least 1 and at most the last page;
  - a "First page" link to `/orders` (keeping the other parameters) only when the page does not exist, that is when `page` is past the last page or is not a valid page value. Page 1 always exists, so a "First page" link is never shown for page 1, including for a list with no orders.
  For a page value that is not valid (criterion 6), the page shown is empty and has no Next or Previous link; only the First page link is shown.
  The sort links in the table header go to `/orders?sort=...` without a `page`, so a new sort starts at page 1.
- **Customer view.** The customer filter (`customerOf`) is applied before paging, as today; the paging links are the same for both views.
- **Performance.** The database still reads every order and its lines on each request, as today. This change limits the rows rendered and sent to the browser to 50 per page. Reading less from the database needs paging in SQL and a `total` sort computed in the database; that is a follow-up, not part of this change (see Assumptions).

## Alternatives

- **Page in SQL with `LIMIT` and `OFFSET`.** It reads less from the database, but the `total` sort is computed in memory from the lines, so the SQL would need the totals too. That is a larger change than the ticket asks for, so it is deferred.
- **Cursor paging (`after=<id>`).** It is stable when orders are added during browsing, but the ticket asks for `?page=2`, and the sort keys do not give a single cursor column. Rejected.
- **Client-side paging.** The full list would still be sent to the browser. Rejected.

## Acceptance criteria

1. `GET /orders` with no `page` shows the first 50 orders of the list in the chosen sort order, and no more than 50 rows.
2. `GET /orders?page=2` shows orders 51 to 100 of the same list in the same sort order; with 120 orders, page 2 shows 50 rows and page 3 shows the last 20.
3. `GET /orders?sort=total&page=2` shows page 2 of the list sorted by total, and its Next and Previous links contain `sort=total`.
4. Below the table, a link labelled Next goes to the next page when a later page exists, and a link labelled Previous goes to the previous page when that page exists. On the last page there is no Next link; on page 1 there is no Previous link.
5. With 120 orders, `/orders?page=4` (past the last page 3) shows an empty table, a Previous link to page 3 and a First page link to `/orders`; `/orders?page=99` shows an empty table and a First page link to `/orders` but no Previous link.
6. A page value that is not a positive safe whole number (for example `page=0`, `page=-1`, `page=abc`, `page=2.0`, or `page` given twice) shows an empty table and a First page link to `/orders`.
7. With no orders at all, `/orders` shows an empty table and no First page link, since page 1 exists.
8. A customer's `/orders?page=2` shows only that customer's orders, paged in the same way; a customer never sees another customer's order on any page.
9. `GET /api/orders` and `GET /api/orders.csv` return all orders, not one page, as before.
10. The sort header links in the table do not carry a `page` value.

## Risks and rollback

- **Risk: the page still loads all rows.** The database still reads all orders and lines on each request; the change limits rendering and transfer only. The requester has accepted this for this change (see Assumptions); reading less from the database is a follow-up.
- **Risk: rows move between pages when orders are added while a user browses.** The list is sorted by date, newest first, so a new order moves every later row one place down. Accepted; this is normal for offset paging and is not fixed here.
- **Risk: a broken `page` value gives a wrong slice.** Covered by the parsing rule and by criterion 6, with the values listed there.
- **Rollback:** revert the commit. No schema or data change is made, so reverting restores the full list with no data to undo.
- The ticket asks for no change to gates, workflows or configuration, and none is made.

## Assumptions

- A `page` value that is not a positive safe whole number is a page that does not exist, not an error; the page shows an empty table with a First page link, not an HTTP 400.
- Paging links keep every other query parameter; today the only one on `/orders` is `sort`.
- The page size of 50 is fixed in code, not a setting.
- The sort keys and their order do not change.
- It is enough for this change that only the shown rows are paged; the database may still read every order on each request. Requester answer (feedback on the first draft, 2026-12-25): yes. Paging in SQL, with the `total` sort computed in the database, is a follow-up.

## Open questions

None.
