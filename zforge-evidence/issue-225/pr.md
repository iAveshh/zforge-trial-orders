# Keep an internal note on a customer

## Why

Agreements with a customer, such as "call before delivery", are kept in private notebooks. Staff need to see them on the customer page.

## What changed

Staff can now keep one internal note on each customer and read it on the customer page. Customer accounts never see it.

- The customer page shows the note under a "Note" heading, or "No note" when there is none.
- A form on the customer page saves the note. Saving an empty note, or only spaces, removes it.
- A note of more than 500 characters is refused with a clear message, and the stored note stays as it was.
- The note is shown as plain text, so markup typed in it shows as text.
- The note is not in the customer list, the CSV export, any JSON answer or the customer import.

## How verified

Automated tests: the full test suite, the type check and the build, with the result recorded in the evidence. Each criterion:

- AC1: Test "shows a Note heading and a form that posts to the note route" in customer-note.test.ts - passed
- AC2: Test "refuses a note of 501 characters, says so, and keeps the stored note" in customer-note.test.ts - passed
- AC3: Test "removes the note when the value is spaces only" and "removes the note when the value is empty" in customer-note.test.ts - passed
- AC4: Test "shows No note for a customer without a note" in customer-note.test.ts - passed
- AC5: Test "shows markup in the note as text" in customer-note.test.ts - passed
- AC6: Test "shows the note in no page or answer the customer may reach" in access-customer.test.ts - passed
- AC7: Tests "shows the note on the customer page and in no other GET answer", "gives the customers of the JSON list no note key" and "skips the holder row in the import and keeps the note" in customer-note.test.ts - passed

Manual checks: none. Not verified: how the form looks in a browser; it was checked only through the HTML the tests read.

## Risk and rollback

- The main risk is a route that returns a whole customer row to a customer account. The note is read only by the staff customer page and the note route, and tests check each customer-reachable page and answer.
- The change adds one column with an empty default, so existing customers and their imports are not affected.

- **Not checked:** how the note form looks in a real browser; the tests read the HTML only. Covered instead by the tests of the page markup and the escaping.
- **To undo:** revert the change and drop the `note` column in a later migration. Notes entered before the undo are lost with the column, so restore them from a backup if they are still needed. No other data depends on the column.

## Out of scope

- Importing customers with notes.
- Notes on orders, invoices or returns.
- Showing the note in the customer list, in exports or in any API answer.
- A history of changes to the note.
