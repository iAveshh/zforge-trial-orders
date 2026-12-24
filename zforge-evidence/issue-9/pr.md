# Show the invoice number on the order page

## Why

Customers on the phone ask for the invoice number, and staff opened each invoice only to read it. The number should be visible on the order page.

## What changed

- The invoice link on an order page now reads "Invoice" followed by the invoice number, for example "Invoice INV-2026-00001". It still goes to the same invoice page. The number is escaped like the rest of the page.
- An order without an invoice renders the page as before: no invoice link.
- The order JSON responses (create, add line, place, cancel and ship) carry a new field `invoiceNumber`, the number or null without an invoice. It is documented in the API docs. No other field of the order changed.
- The data comes from the existing invoice lookup in the order store, so no migration and no change to how invoice numbers are issued.
- The list of orders is not changed in this diff.

## How verified

- AC1: test/invoices.test.ts "makes an invoice and pays it through the forms" - passed
- AC2: test/invoices.test.ts "makes an invoice and pays it through the forms" - passed
- AC3: test/invoices.test.ts "shows no invoice link for an order without an invoice" - passed
- AC4: test/orders.test.ts "gives the invoice id and number in the order JSON" and "gives a null invoice id and number on the add-line, place and cancel responses without an invoice" - passed; the API doc entry was checked by reading it
- AC5: manual check of the diff: the change touches no list rendering; the only page change is the invoice line on the order page (src/orders/pages.ts) - passed
- AC6: the full test run (type check, the vitest suite, the Python tests of the invoice service) and the build both exit 0 - passed

Manual checks: the review and the security read of the diff are recorded in the evidence folder.

Not verified: a browser check of the rendered order page. The tests check the HTML text, not the layout on a phone.

## Risk and rollback

- Risk: the order JSON gains a field. The change is additive, so clients that ignore unknown fields are not affected; a client that compares the whole object would see a difference.
- Risk: the number is text from the database. It is escaped by the page's HTML helper.
- Rollback: revert the commit. No data changes, so no data rollback is needed.

## Out of scope

- The order list page (the ticket asks for the order page only).
- How invoice numbers are issued, invoice totals and the invoice page itself.
- The invoice service.
