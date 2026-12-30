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

The test suite and the build passed on the recorded run. Each acceptance criterion:

- AC1: Test "stores and returns %j" and "refuses %j and adds no warehouse" in warehouse-phone.test.ts - passed
- AC2: Test "answers an empty phone for %j" in warehouse-phone.test.ts - passed
- AC3: Test "stores and returns %j" in warehouse-phone.test.ts - passed
- AC4: Test "adds a warehouse with 201, and the list shows it after Main" in warehouses.test.ts - passed
- AC5: Test "gives existing warehouses, and inserts that do not name it, an empty phone" in warehouse-phone-migration.test.ts - passed
- AC6: Test "refuses %j and adds no warehouse" in warehouse-phone.test.ts - passed
- AC7: Read docs/api.md in the diff against the spec - passed

No manual checks were made.

## Risk and rollback

- The change adds a column to the warehouse table, which every warehouse read uses. The column has a default, so existing queries keep working. Risk is low.
- The migration is numbered 024, as the approved spec says. The workflow names 026 as the next free number. The deploy runs before merge and applies 024 to the protected database, so the number must be settled before the deploy. Renaming the file after the deploy stops the app from starting.
- **Not checked:** Only the branches fetched into this copy of the repository were compared for migration numbers. Other branches may use 024 or 025. The test results were recorded before this run; zforge runs the tests again on the final code. The documentation check was a reading, not a test.
- **To undo:** Revert the change and drop the new column with a new migration. If phone numbers were entered, they are lost unless restored from a backup.

## Out of scope

- The warehouse pages do not show or edit the phone number.
- Changing the phone number of a warehouse that already exists.
