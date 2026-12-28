# Open the right orders from the overview

## Why

On the overview, "Draft orders" and "Orders to ship" both opened the list of all orders. The reader had to pick the status by hand each time.

## What changed

Each of the two overview links now opens the list with only the orders it counts.

- "Draft orders" opens the draft orders.
- "Orders to ship" opens the placed orders, including overdue ones.
- The numbers beside the links are unchanged.

## How verified

The type check, the application tests, the invoice service tests and the build passed. New tests cover both links and both numbers.

- AC1: Test "opens the list with only draft orders" - passed
- AC2: Test "opens the list with only placed orders" - passed
- AC3: Tests "shows the number of draft orders" and "shows the number of placed orders" - passed

No screenshots were taken: the page looks the same and only the link targets differ. No browser, device or keyboard check was done. The links remain ordinary links.

## Risk and rollback

- The risk is low: two link targets change. No database or permission change.
- A long filtered list is split into pages, as before.
- **Not checked:** clicking the links in a real browser. The new tests read the pages the application sends.
- **To undo:** revert the pull request. No data needs restoring.

## Out of scope

The other links of the overview and the orders list itself.
