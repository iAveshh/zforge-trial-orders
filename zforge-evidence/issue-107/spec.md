# Show a short code next to each customer (issue-107, #107)

## Problem

Lists in the Order desk shorten customer names, for example HH for Harbour Hardware. The application does not know these codes, so the customers page cannot show them and staff must work the code out by hand.

## Goals

- The customers page (`/customers`) shows a column titled Short with the short code of each customer's name.
- The short code is computed with the existing helper `shortCode` in `src/shared/text.ts`. It takes the first letter of up to four words made of letters and digits (runs of `[\p{L}\p{N}]+`, so punctuation and hyphens split words), in capitals. For example "Harbour Hardware" gives "HH" and "Blue-Green Ltd" gives "BGL".

## Non-goals

- Codes that are unique, or stored per customer. The code is derived from the name on each page view; nothing is added to the database.
- Disambiguating codes. Two customers whose names give the same code both show that code.
- Showing the code on other pages (customer detail, new order select, order lists, invoices, emails). Those can follow in later changes.
- Changing `shortCode` itself or its existing behaviour.
- Changing the API response of `GET /api/customers`.

## Design

- In `src/customers/routes.ts`, the `customersPage` table gets a new `<th>Short</th>` column placed directly after `Name`, so the header order is Name, Short, Email, Address. Each row gets a cell with `shortCode(customer.name)`.
- The cell is written with the `html` template tag from `src/web/html.ts`, which escapes every value unless it is itself made with `html`.
- No schema, migration, store or API change. The customer list query (`listCustomers`) is unchanged.
- The helper is imported from `../shared/text.js`, matching the import style of the other modules in `src/`.
- Tests: extend `test/customer-page.test.ts` with a `GET /customers` check for the Short header and the code of a known customer name. `test/text.test.ts` already covers `shortCode` and is not changed.

## Alternatives

- Store a short code per customer in a new column. Rejected: the ticket asks for codes that already exist in the helper, and a new column needs a migration and data entry for every customer.
- Add the code to the `/api/customers` response as well. Rejected for this change: the ticket asks for the customers page only, and the API contract is documented in `docs/api.md`.
- Put the column at the end of the table. Rejected: the code belongs next to the name the ticket refers to.

## Acceptance criteria

1. `GET /customers` returns a table whose header cells are, in order, `Name`, `Short`, `Email`, `Address`.
2. For each customer row, the cell under `Short` equals `shortCode(name)` for that customer's name, computed with the helper `shortCode` from `src/shared/text.ts`.
3. For the name "Harbour Hardware" the `Short` cell shows `HH`.
4. Two customers whose names give the same code both show that code.
5. A customer whose name has no letters or digits shows an empty `Short` cell, and the page still renders.
6. A customer name containing `<`, `&` or `"` appears escaped in the `Short` cell; the derived code itself contains only capital letters and digits, so no raw markup reaches the page through this column.
7. The Name, Email and Address cells, the add-customer form and the price-list form render as before; `test/customer-page.test.ts` passes without changes to its existing assertions.
8. The `GET /api/customers` response is unchanged.
9. `bash scripts/test.sh` and `npm run build` (which runs `tsc -p tsconfig.build.json`) pass.

## Risks and rollback

- Low risk: a presentation-only change in one page function, with no data write.
- Names with no letters or digits give an empty cell; this is the helper's existing behaviour and is covered by criterion 5.
- Names with many words are cut to four letters by the helper; this is intended by the helper.
- Rollback: revert the commit that adds the column. No data, schema or API change needs undoing.
- The ticket's text contains no instructions for the workflow; nothing in it was acted on.
- The run prompt's tier is medium; the change does not appear riskier than that.

## Assumptions

- "Short code" means exactly the output of the existing `shortCode` helper, as the ticket says.
- The column title is `Short`, as the ticket says.
- The `Short` column sits after `Name` (the ticket does not give a position).
- The issue number is #107, taken from the change id `issue-107`.
- No Jira project is configured in `zforge.yaml`, so the spec title has no Jira id.

## Open questions

- None for this stage. If the requester wants the code on other pages or in the API, that is a separate change.
