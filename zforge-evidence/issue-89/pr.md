# Filter the order list by status

## Why

Staff only care about placed orders and had to scroll past the rest on `/orders`, which always showed every order. The list now narrows to one status when asked.

## What changed

- `/orders?status=<status>` shows only the orders with that status, for `draft`, `placed`, `shipped` and `cancelled`.
- A row of links above the list reads All, Draft, Placed, Shipped and Cancelled. The active filter is shown as plain text, and All is plain text when no filter is set.
- The column sort links keep the active status, so sorting and filtering combine.
- Without a status, or with an unknown or repeated status, the list shows every order, as before.
- For a customer, the filter applies to the customer's own orders only. The customer view still has no "New order" link.
- The helper that reads the status is in a new module next to the sort helper. The list route applies it after the customer's own orders are selected.

The JSON API and the CSV download are unchanged. No schema, data or configuration changed.

## How verified

Tests run: `bash scripts/test.sh` (typecheck and the full test suite) and `npm run build`. Both passed.

- AC1: test/orders-status-filter.test.ts - "shows only the <status> orders (criterion 1)" for each of the four statuses - passed
- AC2: test/orders-status-page.test.ts - "the status links of the order list" - passed
- AC3: test/orders-status-filter.test.ts - "lists all four orders with no status (criterion 3)" - passed
- AC4: test/orders-status-filter.test.ts - "lists all four orders for an unknown status or a repeated status (criterion 4)" - passed
- AC5: test/orders-status-filter.test.ts - "combines the status with the sort, and keeps the status in the sort links (criterion 5)"; test/orders-status-page.test.ts - "the sort links of the order list keep the filter" - passed
- AC6: test/orders-status-filter.test.ts - "shows a customer only its own orders with that status, and no New order (criterion 6)" - passed
- AC7: test/orders-status-filter.test.ts - "the order API ignores the status filter (criterion 7)" for the JSON API and the CSV download - passed

Unit tests for the parsing and filtering helpers are in test/filter.test.ts and passed.

Manual checks: none. The list was checked through the HTTP tests above, not in a browser.

Not verified: the layout of the status links in a browser, and the CSV download when a filter is set (the spec leaves it unfiltered, and that is kept).

## Risk and rollback

- Low risk: a read-only change to the order list page and its route. No data is written.
- Rollback: revert the change. Nothing is stored, so no data needs restoring.

## Out of scope

- The JSON API and the CSV download. They still return every order.
- Filtering by anything other than status, and persisting the chosen filter between visits.
- New statuses or new status changes.
- Whether the CSV download should follow the filter. The spec leaves that as an open question for a follow-up.
