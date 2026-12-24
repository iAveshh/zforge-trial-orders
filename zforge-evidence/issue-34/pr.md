# Add customer price lists

## Why

Agreed prices are kept in a spreadsheet that only one person has. This change puts price lists into the application, so agreed prices can be kept, read and given to customers there.

## What changed

- Two new tables for price lists and their prices, and a nullable price list on customers. The migration is `db/migrations/006_price_lists.sql`.
- List names are unique regardless of case and surrounding spaces. A taken name is refused with `name_taken` (409).
- Four calls: add a price list, list the price lists, set a product's price on a list (added when new, changed when already on the list), and give a customer a price list or remove it.
- `GET /api/customers` and `POST /api/customers` now also return `priceListId` (`null` when the customer has none). Nothing else in those answers changed.
- `docs/api.md` describes the new calls, their bodies, answers and error codes, including `name_taken`.

Order, quote and invoice prices are not changed. Orders still use the product price.

## How verified

Tests run: `bash scripts/test.sh` (type check and the full test suite) passed, and `npm run build` succeeded.

Manual checks: `docs/api.md` was read against the calls and their error codes.

Not verified:
- Two inserts of the same list name at the same moment. The code answers `name_taken` in that case, but no test runs concurrent requests.

Acceptance criteria:
- AC1: test/price-lists.test.ts, "creates a list with no prices" - passed
- AC2: test/price-lists.test.ts, "lists the lists" - passed
- AC3: test/price-lists.test.ts, "sets the price of a product, and changes it when set again" - passed
- AC4: test/price-lists.test.ts, "gives a customer a price list and removes it again" - passed
- AC5: test/price-lists.test.ts, "shows priceListId on customers, null for a new customer" - passed
- AC6: test/price-lists.test.ts, "refuses %s" (missing, not text, blank, zero byte, over 200 characters) - passed
- AC7: test/price-lists.test.ts, "refuses a name that is taken, ignoring case and spaces, and leaves the list as it was"; test/price-lists-store.test.ts - passed
- AC8: test/price-lists.test.ts, price refusal tests (not a whole number, out of range, missing) - passed
- AC9: test/price-lists.test.ts, "answers not_found for an unknown list, product or customer" - passed
- AC10: docs/api.md, read against the calls (manual check) - passed
- AC11: `bash scripts/test.sh` and `npm run build` - passed

## Risk and rollback

- The schema change adds one nullable column on `customers` and two new tables. Existing rows and calls are not changed by the deploy itself.
- Rollback: first delete the `006_price_lists.sql` row from `schema_migrations` (otherwise a build without this migration fails at start-up), then drop the new column and the two tables. Price lists entered through the new calls are lost on rollback.
- Migration order: this change uses migration number 006, as the requester asked. Number 005 is reserved for another change. The migration runner refuses a migration numbered before one already applied, so if the 005 change is applied to a database after this one, the migrate step fails there. The two changes must be sequenced before both are deployed.
- The price ceiling of 10000000 cents is the same as the product price limit. A later change must keep the two equal.
- The new error code `name_taken` is additive; clients that do not know it still get a 409 with a readable message.

## Out of scope

Using price lists on orders, quotes or invoices; editing or deleting a price list; removing a single price from a list; importing the spreadsheet; currency and tax handling.
