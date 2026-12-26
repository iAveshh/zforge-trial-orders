# Remove a line from a draft order

## Why

A wrong product on a draft order could only be fixed by cancelling the order and starting again.

## What changed

Planned, not built yet:

- A Remove button on each line of a draft order, for staff and admins.
- A new call, `POST /api/orders/:id/remove-line`, that removes one line of a draft and returns the order.
- Orders that are not drafts are refused with `not_draft`; a line of another order gives `not_found`.
- The API documentation describes the call.

## How verified

Not built yet. The plan is to write tests first for the call, the button, the refusals and the customer access rule, then run `bash scripts/test.sh` and `npm run build`.

## Risk and rollback

A removed line is gone, and adding the product again takes the current price. There is no schema change, so reverting the pull request removes the feature; lines already removed stay removed.

## Out of scope

Changing the quantity of a line, undo or history of removed lines, and removing several lines at once.
