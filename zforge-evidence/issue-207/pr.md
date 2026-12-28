# Open the right orders from the overview

## Why
Both order links on the overview open the list of all orders, so the status has to be picked by hand.

## What changed
Planned: "Draft orders" opens only draft orders, and "Orders to ship" opens only placed orders. The numbers stay as they are.

## How verified
Not built yet. The plan is a test written first for both links, the filtered lists and the unchanged numbers, then the full test run and the build.

## Risk and rollback
Low risk: only two link targets change. Rollback is reverting the pull request.

## Out of scope
The other links of the overview.
