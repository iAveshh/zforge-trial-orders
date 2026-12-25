# Show a short code next to each customer

## Why

Staff shorten customer names in their lists (for example HH for Harbour Hardware), but the customers page does not show those codes, so staff work them out by hand.

## What changed

The customers page (`/customers`) has a `Short` column after `Name`. Each row shows `shortCode(name)` from `src/shared/text.ts`. The value is written through the `html` template tag, so it is escaped. `shortCode` is added to `src/shared/text.ts` on this branch, since `main` does not have it, and it has unit tests in `test/text.test.ts`. Nothing is stored: no schema, migration, store or API change. `GET /api/customers` is unchanged.

## How verified

- `bash scripts/test.sh` passes: type check clean, then the full test suite with no failures.
- `npm run build` passes.
- The new tests are in `test/customer-page.test.ts`, in the block `customers list short codes`. The existing assertions in that file are unchanged.
- Manual checks: none.
- Not verified: the page in a browser. The tests check the rendered HTML only.

- AC1: test/customer-page.test.ts, "customers list short codes" > "shows the header cells Name, Short, Email, Address in that order" - passed
- AC2: test/customer-page.test.ts, "customers list short codes" > "shows the code of shortCode(name) for each customer" - passed
- AC3: test/customer-page.test.ts, "customers list short codes" > "shows HH for Harbour Hardware" - passed
- AC4: test/customer-page.test.ts, "customers list short codes" > "shows the same code for two customers whose names give the same code" - passed
- AC5: test/customer-page.test.ts, "customers list short codes" > "shows an empty Short cell for a name with no letters or digits" - passed
- AC6: test/customer-page.test.ts, "customers list short codes" > "escapes a name with markup in the Short cell" - passed
- AC7: test/customer-page.test.ts, existing assertions unchanged; the file passes - passed
- AC8: test/customer-page.test.ts, "customers list short codes" > "keeps the API shape: no short key in the customers of GET /api/customers" - passed
- AC9: `bash scripts/test.sh` and `npm run build` both pass - passed

## Risk and rollback

Low risk: a presentation-only change to one page, with no data write. No database, API or configuration change. Rollback: revert the commit that adds the column. Nothing needs undoing in data.

## Out of scope

Showing the code on other pages (customer detail, new order select, order lists, invoices, emails), in the API, or stored per customer. Changing the behaviour of `shortCode`. Making the codes unique: two customers with the same code both show it.
