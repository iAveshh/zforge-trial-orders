# Keep an internal note on a customer

## Why

Agreements with a customer, such as "call before delivery", are kept in private notebooks. Staff need to see them on the customer page.

## What changed

Staff can now keep one internal note on each customer and read it on the customer page. Customer accounts never see it.

- The customer page shows the note under a "Note" heading, or "No note" when there is none.
- A form on the customer page saves the note. Saving an empty note, or only spaces, removes it.
- A note of more than 500 characters is refused with a clear message, and the stored note stays as it was.
- The note is shown as plain text, so markup typed in it shows as text.
- The note is not in the customer list, the customer import, or any answer a customer account can reach.

## How verified

Automated checks: the type check, the full test suite and the build all passed in this stage.

- AC1: Test "shows a Note heading and a form that posts to the note route" in customer-note.test.ts - passed
- AC2: Test "refuses a note of 501 characters, says so, and keeps the stored note" in customer-note.test.ts - passed
- AC3: Tests "removes the note when the value is spaces only" and "removes the note when the value is empty" in customer-note.test.ts - passed
- AC4: Test "shows No note for a customer without a note" in customer-note.test.ts - passed
- AC5: Test "shows markup in the note as text" in customer-note.test.ts - passed
- AC6: Test "shows the note in no page or answer the customer may reach" in access-customer.test.ts - passed
- AC7: Test "shows the note on the customer page and in no other GET answer" in customer-note.test.ts, and test "skips the holder row in the import and keeps the note" in customer-note.test.ts, and the customer-account test "shows the note in no page or answer the customer may reach" in access-customer.test.ts (it covers the customer's own orders export) - passed

Manual checks: none. Not verified: how the note form looks in a real browser; the tests read the HTML only.

## Risk and rollback

- The main risk is a route that returns a whole customer row to a customer account. The note is read only by the staff customer page and the note route, and tests check each customer-reachable page and answer.
- The change adds one column with an empty default, so existing customers and their imports are not affected.
- **Not checked:** how the note form looks in a real browser; the tests read the HTML only. The customer list has no CSV export. The GET sweep's holder customer has no orders, so it does not test the staff orders export for a customer who has both orders and a note; the source search of `src/` is the evidence for that.
- **To undo:** revert the change and drop the `note` column in a later migration. Notes entered before the undo are lost with the column, so restore them from a backup if they are still needed. No other data depends on the column.

## Out of scope

- Importing customers with notes.
- Notes on orders, invoices or returns.
- Showing the note in the customer list, in exports or in any API answer.
- A history of changes to the note.
