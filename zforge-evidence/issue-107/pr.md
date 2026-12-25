# Show a short code next to each customer

## Why

Staff shorten customer names in their lists (for example HH for Harbour Hardware), and the application did not know those codes. The customers page now shows the code, so staff no longer work it out by hand.

## What changed

- `src/shared/text.ts` gains `shortCode`, which takes the first letter of up to four words made of letters and digits, in capitals ("Harbour Hardware" gives "HH", "Blue-Green Ltd" gives "BGL"). The spec described this helper as already existing; on the default branch it did not, so this change adds it.
- `src/customers/routes.ts`: the customers page table has a `Short` column directly after `Name`. Each cell is written through the `html` template, so the value is escaped.
- `test/customer-page.test.ts` gains checks for the header order, the codes, a name with no letters or digits, markup in a name, and the unchanged API response.
- `test/text.test.ts` gains a test for `shortCode`.

No schema, migration, store or API change. The code is derived on each page view and is not stored. The codes are not unique, and two customers with the same code both show it.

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

Not verified: the visual layout of the new column in a browser. A repository-wide search for other uses of `shortCode` was not completed by the reviewer; the change only adds one use in the customers page.

## Risk and rollback

Low risk: a presentation change in one page function, with no data write and no API change. Rollback: revert the commit that adds the column and the helper.

Merge risk: a pending change deletes `shortCode` and its tests as unused. If that change merges before this one, the build fails. If this one merges first, the deletion must be dropped or reworked. A human needs to decide the merge order.

## Out of scope

- Showing the code on other pages (customer detail, new order select, order lists, invoices, emails).
- Storing a code per customer, or making codes unique.
- Adding the code to `GET /api/customers`.
- Changing the behaviour of `shortCode` for existing callers.
