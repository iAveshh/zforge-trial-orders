# Show a short code next to each customer

## Why

Staff shorten customer names in their lists (for example HH for Harbour Hardware), and the application did not show those codes. The customers page now shows the code next to each name, so staff no longer work it out by hand.

## What changed

- `src/customers/routes.ts`: the customers page table has a `Short` column directly after `Name`. Each cell holds `shortCode(name)`, written through the `html` template so the value is escaped. The codes are derived on each page view and are not stored.
- `test/customer-page.test.ts`: new checks for the header order, the code of a known name, two names that give the same code, a name with no letters or digits, a name with markup, and the unchanged response of `GET /api/customers`.

The helper `shortCode` in `src/shared/text.ts` is not changed by this branch; it was already there. No schema, migration, store or API change. The codes are not unique, and two customers whose names give the same code both show it.

## How verified

Tests run: `bash scripts/test.sh` (type check and the full test suite) and `npm run build`. Both passed in the recorded run.

- AC1: test/customer-page.test.ts "shows the header cells Name, Short, Email, Address in that order" - passed
- AC2: test/customer-page.test.ts "shows the code of shortCode(name) for each customer" - passed
- AC3: test/customer-page.test.ts "shows HH for Harbour Hardware" - passed
- AC4: test/customer-page.test.ts "shows the same code for two customers whose names give the same code" - passed
- AC5: test/customer-page.test.ts "shows an empty Short cell for a name with no letters or digits" - passed
- AC6: test/customer-page.test.ts "escapes a name with markup in the Short cell" - passed
- AC7: test/customer-page.test.ts, existing assertions unchanged, whole file passes - passed
- AC8: test/customer-page.test.ts "keeps the API shape: no short key in the customers of GET /api/customers" - passed
- AC9: `bash scripts/test.sh` and `npm run build` - passed

Manual checks: none. The page was not opened in a browser.

Not verified: the visual layout of the new column in a browser.

## Risk and rollback

Low risk: a presentation change in one page function, with no data write and no API change. Rollback: revert the commit that adds the column and the tests. No data, schema or API change needs undoing.

## Out of scope

- Showing the code on other pages (customer detail, new order select, order lists, invoices, emails).
- Storing a code per customer, or making codes unique.
- Adding the code to `GET /api/customers`.
- Changing the behaviour of `shortCode`.
