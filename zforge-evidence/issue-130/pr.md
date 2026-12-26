# Reserve stock when an order is placed

## Why

Orders could be placed for pieces that other orders already needed, and the shortage showed only at shipping.

## What changed

Planned:

- Placed orders hold their pieces in the warehouse they ship from; cancelling or shipping ends the hold.
- An order that needs more than is available, or that no single warehouse can fill from free stock, is refused with `not_enough_stock` and stays a draft.
- Transfers move free pieces only.
- The products API and page show `available`.
- README and API document updated.

## How verified

Not built yet. Plan: tests for each acceptance criterion, including simultaneous placement, then `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

Some orders that were accepted before are now refused. Orders already placed count at once and can make the available number negative. No schema change; revert the code to roll back.

## Out of scope

Reserving for drafts, splitting an order over warehouses, and changes to low-stock marks, the stock report and the warehouse pages.
