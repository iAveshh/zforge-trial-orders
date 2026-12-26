# Remove a line from a draft order

## Why

A wrong product on a draft order could only be fixed by cancelling the order and starting again.

## What changed

- Staff and admins see a Remove button on each line of a draft order. Pressing it removes that line and shows the order again.
- A new call, `POST /api/orders/:id/remove-line` with `lineId`, removes one line of a draft and returns the order.
- Orders that are not drafts are refused with `not_draft`, a line that is not on the order gives `not_found`, and customer accounts are refused.
- The API documentation describes the call and its errors. This is an added call; no existing call changes and there is no migration.

## How verified

The test command `bash scripts/test.sh` and the build command `npm run build` passed. Tests for the call and the page run as admin and as staff.

- AC1: test/remove-line.test.ts "has a Remove button on each line of a draft; pressing it removes that line and shows the order" - passed
- AC2: test/remove-line.test.ts "has no button and refuses the form on a %s order" and test/access-customer.test.ts "gives a customer no Remove button, and answers the remove-line form 403" - passed
- AC3: test/remove-line.test.ts "removes that line only and answers the order" (totals in the page test of AC1) - passed
- AC4: test/remove-line.test.ts "refuses a %s order with not_draft and removes nothing" and "has no button and refuses the form on a %s order" - passed
- AC5: test/remove-line.test.ts "answers 404 for a line of another order or of no order, and removes nothing" and "refuses a line of another order and a line id that is not a number" - passed
- AC6: test/remove-line.test.ts "answers 404 for an unknown order" - passed
- AC7: test/remove-line.test.ts "refuses a line id that is %s, and removes nothing" and "refuses a line of another order and a line id that is not a number" - passed
- AC8: test/access-customer.test.ts "answers 403 not_allowed to the named writes" and "gives a customer no Remove button, and answers the remove-line form 403" - passed
- AC9: test/remove-line.test.ts "leaves a draft with no lines after the last one, which cannot be placed" - passed
- AC10: test/docs.test.ts "describes the call and names it in its error rows" - passed

Not verified: the page was not opened in a browser, so there are no screenshots, and no keyboard or screen reader check or browser support check was made. The button is a plain HTML form button. All Remove buttons have the same accessible name; the product name is in the same row.

## Risk and rollback

A removed line is gone, and adding the product again takes the current price. The button acts at once, without a confirmation. There is no schema change, so reverting the pull request removes the feature; lines already removed stay removed. No feature flag and no new logging or monitoring.

## Out of scope

Changing the quantity of a line, undo or history of removed lines, removing several lines at once, and any change for customer accounts.
