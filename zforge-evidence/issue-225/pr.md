# Keep an internal note on a customer

## Why

Agreements with a customer, such as "call before delivery", are kept in private notebooks. Staff need them on the customer page.

## What changed

Planned: staff get one internal note per customer, shown and changed on the customer page. The note is at most 500 characters and is shown as plain text. Customer accounts never see it on any page or in any answer.

## How verified

Not built yet. The plan is to test the acceptance criteria (AC1 to AC7 in the spec): the form and page, the length limit, the empty-note removal, escaping, and the absence of the note in every customer-reachable page and answer.

## Risk and rollback

The main risk is a route that returns a whole customer row to a customer account. The note is read only by the staff page and the note route. Rollback: drop the new column in a later migration; no other data depends on it.

## Out of scope

- Importing customers with notes.
- Notes on orders, invoices or returns.
- Showing the note in the customer list, in exports or in any API answer.
- A history of changes to the note.
