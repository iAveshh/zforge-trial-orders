# Plan: an internal note on each customer

Staff can read and change one internal note on each customer page. Customer accounts never see it. Five tasks, each leaves the tests green.

Tier: medium. Test command: `bash scripts/test.sh`. Build command: `npm run build`.

### Task 1: The database keeps one note for each customer

The customers table gets a note column. Existing customers start with no note.

Files:
- Create: `db/migrations/024_customer_note.sql`
- Create: `test/customer-note-migration.test.ts`

Steps:
1. Write the failing test first. Mirror `test/customer-phone-migration.test.ts` for migration 024: copy the migrations up to 023 and migrate, insert a customer without a note, copy the migrations up to 024 and migrate (expect `['024_customer_note.sql']`), insert another customer without a note. Then check that both have an empty note, and that `UPDATE customers SET note = NULL` is refused.
2. Run `bash scripts/test.sh`. Expected: the new test fails, because `024_customer_note.sql` does not exist yet.
3. Add the migration: `ALTER TABLE customers ADD COLUMN note text NOT NULL DEFAULT '';`, with a comment line above it saying the empty text means no note.
4. Run `bash scripts/test.sh`. Expected: all tests pass.
5. Commit: `feat: add a note column to customers`.

### Task 2: Staff see and change the note on the customer page

On the staff customer page, a "Note" heading shows the note with a form to change it. An empty note shows "No note". A note over 500 characters is refused with a clear message, and nothing is saved.

Files:
- Modify: `src/customers/store.ts` (two functions: `findCustomerNote` and `setCustomerNote`; the shared `COLUMNS` list does not change)
- Modify: `src/customers/routes.ts` (the customer page loads the note; new form route `POST /customers/:id/note`)
- Create: `test/customer-note.test.ts`

Steps:
1. Write the failing tests first in `test/customer-note.test.ts`, following `test/customer-page.test.ts` and `test/customer-phone.test.ts`. Use a unique marker text for the note in every check, for example `Call before delivery 225`, so that a check never matches the page's own "Note" or "No note" words:
   - the page has a "Note" heading and a form posting to `/customers/<id>/note`;
   - a customer without a note shows "No note";
   - saving "  <marker>  " stores the trimmed text and redirects to the customer page;
   - a note of exactly 500 characters is saved; a note of 501 characters gets status 400, the message "Note is too long (at most 500 characters)", and the stored note does not change;
   - saving spaces only, or an empty value, removes the note and the page then shows "No note";
   - markup such as `<b>x</b>` is shown escaped, as text;
   - an unknown customer id gets the not-found answer and saves nothing.
2. Run `bash scripts/test.sh`. Expected: the new tests fail (no note heading, no route).
3. In `src/customers/store.ts`, add `findCustomerNote(pool, id)`, which returns the text or `''`, and `setCustomerNote(pool, id, note)`, which updates the row and throws `notFound('Customer')` when no row matches. Both touch only the `note` column. The length and trimming rules sit in the route with `readText` (`max: 500`, `optional: true`, label "Note"), as the other fields do in their routes.
4. In `src/customers/routes.ts`, load the note in the `GET /customers/:id` handler in the same `Promise.all`, and show it under a "Note" heading. The note form has a single-line `<input name="note" maxlength="500">`; the page shows "No note" when it is empty. Add the form route `POST /customers/:id/note`. It reads the note with `readText`, calls `setCustomerNote` and redirects to `/customers/<id>`.
5. Run `bash scripts/test.sh`. Expected: all tests pass.
6. Commit: `feat: staff can keep an internal note on a customer`.

### Task 3: Customer accounts never see the note

A signed-in customer gets no note on any page or in any answer it can reach. The pages and answers a customer may reach already leave the note out, because only the staff page and the note route read it (Task 2). This task proves it.

Files:
- Modify: `test/access-customer.test.ts` (add cases)

Steps:
1. Write the tests first. The `setupWorld` helper gives customer `a` its own session token (`a.token`). Set the marker note on customer `a` as staff with `app.form`, then request as `a` with `send(app, method, path, a.token)`:
   - `GET /customers/<a.customerId>`, `POST /customers/<a.customerId>/note` and `POST /customers/<a.customerId>/price-list` are refused (403), and the note still holds the marker after the refused post;
   - each customer-reachable GET in the test's `CUSTOMER_LIST` (`/`, `/orders`, `/orders/<a.placed>`, `/invoices/<a.invoice>`, `/invoices/<a.invoice>/print`, `/returns/<a.ret>/print`, `/api/me`, `/api/orders`, `/api/orders.csv`, `/api/orders/<a.placed>`, `/api/orders/<a.placed>/returns`) answers without the marker;
   - the accounts pages (`/accounts`, `/api/accounts`) are refused for the customer and do not contain the marker.
2. Run `bash scripts/test.sh`. Expected: all tests pass. If a route shows the marker, the test fails. Fix it by removing the whole-row or joined select from that route, not by hiding the text in the page.
3. Commit: `test: customer accounts never see the customer note`.

### Task 4: The note stays out of lists, answers, exports and the import

No list, JSON answer, CSV export or the customer import shows the note. The code has two CSV exports, the orders export (`/api/orders.csv`) and the returns report (`/api/reports/returns.csv`), and no customer export; the plan checks the two that exist, and `say.md` says so.

Files:
- Modify: `test/customer-note.test.ts` (add cases)

Steps:
1. Write the tests first. Create a fresh customer named `Note Holder` with a marker note, then:
   - request every GET route in the route list (the `routeList()` helper) as staff, with each `:param` replaced by the holder's id, and check the marker is absent from each answer. Exception: `GET /customers/<id>` must contain the marker. This covers every JSON answer and both CSV exports;
   - `POST /api/customers` (add a customer), `POST /api/customers/<id>/price-list` and the add-customer form answer do not contain the marker, and the `/api/customers` list items have no `note` key;
   - the customer import (`importCustomers` with a row for the holder's email) skips that row, and the note still holds the marker.
2. Run `bash scripts/test.sh`. Expected: all tests pass, since no list or answer selects the note. If one does, change its query to the shared column list.
3. Commit: `test: the customer note is not in lists, answers, exports or the import`.

### Task 5: The whole change builds

Files: none.

Steps:
1. Run `npm run build`. Expected: the build passes with no errors.
2. Run `bash scripts/test.sh`. Expected: all tests pass.

## Acceptance criteria map

- AC1 (note under a "Note" heading with a form): Task 2.
- AC2 (at most 500 characters; longer refused, nothing saved): Task 2.
- AC3 (empty or spaces-only removes the note; page shows "No note"): Task 2.
- AC4 (customer without a note shows "No note"): Task 2.
- AC5 (plain text; markup has no effect): Task 2.
- AC6 (customer accounts never see the note): Task 3.
- AC7 (list, CSV, JSON answers and import leave the note out): Task 4. The spec names a customer CSV export, but none exists; the two CSV exports that do exist are checked.
- Migration 024: Task 1.

## Decisions

- The note is a single-line input, not a text area, so it has no line breaks to show.
- The note form route is a page form like the price-list form. No JSON route is added, so no answer carries the note.
- The length rule is applied in the route with `readText`, as the other fields are. The store has exactly two functions for the note, as the spec requires.
- The staff-only rule comes from the existing gate, which refuses customer accounts on these routes. No new role check is needed, and no protected file changes.
