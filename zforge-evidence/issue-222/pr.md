# Save and show a phone number for each warehouse

## Why

Drivers call the warehouse, and staff look its number up on a paper list. The number should be stored with the warehouse and shown by the API.

## What changed

Each warehouse can now have a phone number, and the warehouse API shows it. Warehouses that exist already show an empty phone number.

- A warehouse can be saved with an optional phone number of up to 40 characters.
- The list of warehouses and the answer to adding one both include the phone number.
- A database change adds the phone column. Existing warehouses get an empty value.
- The API documentation describes the phone number.

## How verified

The full test suite and the build passed on the final code. Each acceptance criterion:

- AC1: Test "stores and returns %j" (up to 40 characters) and "refuses %j and adds no warehouse" (a non-text value) in warehouse-phone.test.ts - passed
- AC2: Test "answers an empty phone for %j" in warehouse-phone.test.ts - passed
- AC3: Test "stores and returns %j" in warehouse-phone.test.ts, which reads the list back - passed
- AC4: Test "adds a warehouse with 201, and the list shows it after Main" in warehouses.test.ts - passed
- AC5: Test "gives existing warehouses, and inserts that do not name it, an empty phone" in warehouse-phone-migration.test.ts - passed
- AC6: Test "refuses %j and adds no warehouse" (a 41-character value) in warehouse-phone.test.ts - passed
- AC7: Read docs/api.md in the diff - passed

No manual checks were made.

## Risk and rollback

- The change adds a column to the warehouse table, which every warehouse read uses. The column has a default, so existing queries keep working. Risk is low.
- **Not checked:** The migration was tested on a small test database, not on a copy of the live data. The docs check (AC7) was a reading, not a test. No one has looked at the warehouse pages, which do not show the phone yet.
- **To undo:** Revert the change and drop the new column with a new migration. Any phone numbers entered are lost unless restored from a backup.

## Out of scope

- The warehouse pages do not show or edit the phone number.
- Changing the phone number of a warehouse that already exists.
