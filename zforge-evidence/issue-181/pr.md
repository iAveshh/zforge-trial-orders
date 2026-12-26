# Change the note of a draft order

## Why
The note of an order could only be set when the order was made, so a typing error in it stayed for ever.

## What changed
- The page of a draft order has a Note field with a save button, for admin and staff.
- A new call, POST /api/orders/:id/note, changes the note and returns the order.
- The note is trimmed and limited to 500 characters, with a browser line break counted as one. An empty note removes it.
- Placed, shipped and cancelled orders refuse the change. Customers may not make it, also on their own drafts.
- The API documentation and the README describe it.
- The default branch, which brought removing a line from a draft, was merged in; both features are kept.

## How verified
The test script (type check, vitest and pytest) and the build passed after the default branch was merged in. Live HTTP checks and a burst of simultaneous note, add-line, place and cancel requests ran before that merge and were not repeated; the burst did not include removing a line. The form was not tried in a real browser. No automated test races a note change against placing or cancelling; that relies on the order row lock.

- AC1: test/order-note.test.ts, "holds the present note, escaped and without added whitespace, for admin and staff" and "saves the note of the form and redirects to the order, with CRLF stored as LF" - passed
- AC2: test/order-note.test.ts, "saves the trimmed note of a draft through the API and answers the order" - passed
- AC3: test/order-note.test.ts, "answers 409 not_draft for a placed, shipped or cancelled order, to admin and staff" - passed
- AC4: test/order-note.test.ts, "is not there for a placed, shipped or cancelled order, or for a customer" - passed
- AC5: test/order-note.test.ts, "removes the note for an empty text or spaces only" - passed
- AC6: test/order-note.test.ts, "refuses bad input with 400 invalid_input and changes nothing" and "counts a CRLF as one character for the limit of 500" - passed
- AC7: test/order-note.test.ts, "accepts and stores a note of 500 characters whose line break is sent as CRLF" - passed
- AC8: test/order-note.test.ts, "answers 403 not_allowed on both routes, also for its own draft" and "answers 404 not_found for an unknown order" - passed

## Risk and rollback
This adds a write route, closed to customers. If two people edit the same note, the last save wins and no history is kept. There is no schema change, so rollback is reverting the pull request; notes already changed keep their new text.

## Out of scope
A history of changes, changing other order fields, and changing the note of an order that is no longer a draft.
