# Plan: show a short code next to each customer (issue-107)

Source: `zforge-evidence/issue-107/spec.md`, approved. Tier: medium.
Project commands used: `bash scripts/test.sh` (tests) and `npm run build` (build). No other project command is used. Commits are made by the workflow; the build stage only writes the code.

## Task 1: failing tests for the Short column

Files: `test/customer-page.test.ts` (add a block; existing assertions unchanged).

Covers criteria 1, 2, 3, 4, 5, 6.

1. Add `import { shortCode } from '../src/shared/text.js';` with the other imports.
2. After the `customers list links` block, add `describe('customers list short codes', ...)` with a helper `shortCellOf(customerId)` that reads `GET /customers` and returns the text of the `<td class="short">` cell in the row whose link is `href="/customers/${customerId}"`. The row is the `<tr>...</tr>` block (regex `/<tr>[\s\S]*?<\/tr>/g`) that contains that exact href, so rows are matched by the customer id returned from `newCustomer`, never by name.
   - `shows the header cells Name, Short, Email, Address in that order`: `GET /customers`; collect the texts of the `<th>` cells of the customers table and expect `['Name', 'Short', 'Email', 'Address']`.
   - `shows HH for Harbour Hardware`: create customer `Harbour Hardware` with a unique email; `shortCellOf(id)` must equal `HH`.
   - `shows the code of shortCode(name) for each customer`: create `Blue-Green Ltd` (expect `BGL`) and `Harbour Hardware Ltd` (expect `shortCode('Harbour Hardware Ltd')`, which is `HHL`).
   - `shows the same code for two customers whose names give the same code`: create `Harbour Hardware` and `Hot Hub` with unique emails; both `shortCellOf` results must equal `HH`.
   - `shows an empty Short cell for a name with no letters or digits`: create customer `!!!` with a unique email; `GET /customers` returns 200 and `shortCellOf(id)` equals the empty string. (`readCustomer` only checks type and length, so this name is accepted.)
   - `escapes a name with markup in the Short cell`: create customer `<i>Ann</i>` with a unique email; the page must not contain the raw `<i>Ann</i>`, and `shortCellOf(id)` must equal `shortCode('<i>Ann</i>')` (which is `IAI`, three words), containing only capitals and digits.
3. Run `bash scripts/test.sh`. Expected result: the new Short tests fail because the column does not exist yet; every existing test in the file passes.

## Task 2: add the Short column to the customers page

Files: `src/customers/routes.ts`.

Covers criteria 1, 2, 5, 6, 7.

1. Add `import { shortCode } from '../shared/text.js';` before `import { html, type Html } from '../web/html.js';`, keeping the imports in alphabetical order by path.
2. In `customersPage`, add `<th>Short</th>` directly after `<th>Name</th>` in the `<thead>` row.
3. In the `<tbody>` row template, add `<td class="short">${shortCode(customer.name)}</td>` directly after the name cell. The `html` tag escapes the value, and the derived code holds only capital letters and digits.
4. Do not change `listCustomers`, the `/api/customers` route, the add-customer form or the price-list form.
5. Run `bash scripts/test.sh`. Expected result: all tests pass, including the Task 1 tests and the unchanged existing assertions in `test/customer-page.test.ts`.

## Task 3: type check and build

Covers criterion 9.

1. Run `npm run build` (runs `tsc -p tsconfig.build.json`). Expected result: passes with no errors.
2. If it fails, fix the type error in `src/customers/routes.ts` only, then rerun `npm run build` and Task 2 step 5.

## Task 4: API unchanged

Covers criterion 8.

1. Run `bash scripts/test.sh`. Expected result: all tests pass, including the existing `/api/customers` tests, which are not changed.
2. Add one assertion to the Task 1 block: `GET /api/customers` returns customers with no `short` key in any entry, so the API shape stays the same. Expected result: passes.

## Criteria coverage

- 1 (header order): Task 1 header test; Task 2 step 2.
- 2 (cell equals shortCode): Task 1 shortCode test; Task 2 step 3.
- 3 (Harbour Hardware gives HH): Task 1 HH test.
- 4 (same code for two customers): Task 1 same-code test.
- 5 (empty cell, page renders): Task 1 empty-cell test; Task 2 step 3.
- 6 (escaping): Task 1 escaping test; Task 2 step 3.
- 7 (other cells unchanged): Task 2 step 4; Task 2 step 5 with the unchanged existing assertions.
- 8 (API unchanged): Task 4.
- 9 (test and build pass): Task 2 step 5; Task 3 step 1.

## Notes

- Formatting: zforge formats the change's files; no formatting step is listed.
- This change reads and sets no local-service variable; the tests use the database the test script already provides.
- Rollback: revert the commit that adds the column.
