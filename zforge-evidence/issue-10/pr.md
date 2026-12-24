# Sort orders by date, customer or total (issue-10)

## Why

The order list shows only the newest orders first and has no total. Users who want the orders of one customer, or the largest orders, cannot get them without reading the whole list.

## What changed

Planned, not built yet:

- The order list gets a Total column with the same total as the order page.
- `/orders?sort=date`, `/orders?sort=customer` and `/orders?sort=total` sort the list. Without a sort, or with an unknown value, the list stays newest first.
- The Created, Customer and Total column titles are links that sort the list.
- The API is unchanged.

## How verified

Not built yet. The plan is to add tests for AC2 to AC4 (each sort value), AC5 and AC6 (the fallback on a missing or unknown value), AC1 (the Total column matching the order page) and AC8 (the unchanged API response), then run the project test command. Before and after screenshots of `/orders` will be attached, or the reason for none given. The sort links are plain anchors with no script, which is why they need no browser-specific work; a keyboard check of the three links (AC7) is planned, and no browser beyond the test setup is checked.

## Risk and rollback

The list now loads the lines of the listed orders, which costs more time on a long list. The change adds a query parameter and a column and needs no schema change; reverting the commit restores the list.

## Out of scope

- Sorting in the API.
- Paging, filtering and a reverse sort order.
- Changes to how totals are computed.
