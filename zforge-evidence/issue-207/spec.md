# Open the right orders from the overview (issue-207, #207)

## Problem
On the overview, "Draft orders" and "Orders to ship" both open the list of all orders. The reader then picks the status by hand each time.

## Goals
- "Draft orders" opens the orders list with only draft orders.
- "Orders to ship" opens the orders list with only placed orders.
- The numbers beside the links stay as they are.

## Non-goals
- The other links of the overview.
- Any change to the orders list itself.

## Design
The orders list already filters by status through its address. Only the two link targets on the overview change.

- `src/web/overview.ts`: "Draft orders" links to `/orders?status=draft`. "Orders to ship" links to `/orders?status=placed`. The count query is not touched.
- A test (for example `test/overview-links.test.ts`), written first. It checks three things:
  - Each link with its label: `<a href="/orders?status=draft">Draft orders</a>` and `<a href="/orders?status=placed">Orders to ship</a>`, so swapped targets fail.
  - With a draft, a placed and another-status order present, every row on each opened list has the expected status.
  - The numbers beside both links equal the counts of draft and placed orders.
- The test must not assume an empty database, or that a given order is on page 1 (a page holds 50 orders).

No database, API or permission change. A customer has no overview and is still sent to its own orders.

## Alternatives
- Separate pages for draft and placed orders: more code for what the status filter already does.
- Remembering the last chosen status: does not make each link open its own list.

## Acceptance criteria
1. "Draft orders" on the overview opens the orders list with only draft orders.
2. "Orders to ship" on the overview opens the orders list with only placed orders.
3. The numbers beside the links on the overview stay as they are.

## Risks and rollback
The risk is low: two link targets change. A long filtered list is split into pages, as it is today. Rollback is reverting the pull request.

## Assumptions
- "Orders to ship" means all placed orders, including overdue ones, which matches the number beside the link.

## Open questions
None.
