# Keep an internal note on a customer (issue-225, #225)

## Problem

Agreements with a customer, such as "call before delivery", are kept in private notebooks. Staff cannot see them on the customer page.

## Goals

- Staff see one internal note on each customer page.
- Staff can change the note on the customer page with a form.
- An empty note removes it, and the page then shows "No note".
- Customers with a sign-in never see the note on any page or in any answer.

## Non-goals

- Importing customers with notes. The import of customers stays as it is.
- Notes on orders, invoices or returns.
- Showing the note in the customer list, in any API answer or in exports.
- Notes in more than one part of the page or a history of changes.

## Design

- Add one column to the customers table for the note, as plain text. The empty text means no note. The migration is `024`, the next free number after `023`.
- The note is at most 500 characters, counted as the application counts text length (UTF-16 units). Spaces at its start and end are removed when it is saved.
- Show the note on the staff customer page under a "Note" heading, with a form to save it. The page shows "No note" when the note is empty.
- Add a route that saves the note from the form and returns to the customer page. Only admin and staff accounts may use it, as they can already change the price list of a customer.
- Read and write the note only through two functions used by the staff customer page and the note route. The shared column list used by the customer list, the price-list answer and the customer add answer does not include the note.
- No JSON answer carries the note: the customer list API, the price-list API and the customer add API stay as they are.
- Show the note as plain text. The page already escapes text, so markup in the note is shown as typed and has no effect.
- Customer accounts stay refused on the staff customer pages. The routes a customer account may reach (orders, invoices, returns, accounts and the overview) do not select the customer row or the note, including any joined `SELECT c.*`.
- Tests: the migration, the length limit (a 501-character note is refused and nothing is saved), the empty-note removal, escaping of markup, the staff page and form, the absence of the note in the list, CSV and every JSON answer, and a customer account that gets no note on any page or API answer.

## Alternatives

- A separate notes table with one row per note. Rejected: one note per customer does not need its own table, and a column is simpler to keep out of customer answers.
- Store the note in the customer phone field or in a free-form text file. Rejected: mixes two meanings, and the file would be outside the database.
- Show the note to all signed-in accounts with a hint. Rejected: the ticket says a customer never sees it.

## Acceptance criteria

1. The customer page shows the note under a "Note" heading and a form to change it.
2. The note is saved with at most 500 characters; a longer note is refused with a clear message and nothing is saved.
3. Saving an empty note, or only spaces, removes the note, and the customer page then shows "No note".
4. A customer without a note shows "No note" on the customer page.
5. The note is shown as plain text: markup typed in it appears as text and has no effect on the page.
6. A customer account never sees the note on any page, and no answer it can reach contains the note.
7. The customer list, its CSV export, every JSON answer and the customer import do not include the note.

## Risks and rollback

- Leak risk: a route that returns the whole customer row may reach a customer account. Mitigation: the note is read only by the staff page and the note route, and tests check each customer-reachable route.
- Migration risk: a new column with a default is safe on existing rows. Rollback: the column can be dropped in a later migration; no other data depends on it.
- The ticket text asks for nothing that changes the rules, configuration or workflows. No protected file changes are needed.
- The change touches several files; the tier stays medium, as the run prompt says.

## Assumptions

- "Staff" means admin and staff accounts. Customer accounts are the only signed-in accounts that must not see the note.
- The note is one plain text value per customer, with no history.
- The note is visible only in the staff customer page; no API or export shows it, which is stricter than the ticket requires.

## Open questions

None.
