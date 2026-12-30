# Store an optional phone number for each warehouse

The API now stores and returns an optional phone number for each warehouse. The warehouse pages are unchanged.

## Why

Drivers call the warehouse, and staff look its number up on a paper list. The number should be stored with the warehouse and shown by the API.

## What changed

Warehouses now have an optional phone number, which the API accepts, stores and returns.

- `POST /api/warehouses` accepts an optional `phone` of at most 40 characters. A phone that is not text, or longer than 40 characters, is refused with 400 and nothing is added.
- `GET /api/warehouses` and the answer of `POST /api/warehouses` return `phone` for each warehouse.
- Warehouses that already exist show an empty phone.
- The API documentation describes the new field.

## How verified

- AC1: the "stores and returns" cases in warehouse-phone.test.ts - passed
- AC2: the "answers an empty phone" cases in warehouse-phone.test.ts - passed
- AC3: Test "lists the Main warehouse with its id, name and city" in warehouses.test.ts - passed
- AC4: Test "adds a warehouse with 201" in warehouses.test.ts - passed
- AC5: Test "gives existing warehouses, and inserts that do not name it, an empty phone" in warehouse-phone-migration.test.ts - passed
- AC6: the "refuses" cases (41 characters, a number, a zero byte) in warehouse-phone.test.ts - passed
- AC7: Read the Warehouses section of docs/api.md - passed

The test command and the build passed on the last run. The migration was checked by a test on a database upgraded from before the change.

## Risk and rollback

- The change adds one column to the warehouses table, with an empty default. Existing queries keep working.
- The only code that reads the phone is the warehouse store and its API. The pages do not show or edit it, as the ticket asks.
- **Not checked:** the app was not run by hand, so the warehouse pages were not looked at. The API is covered by tests only.
- **To undo:** revert the code and add a migration that drops the `phone` column. Phone numbers entered after the change are lost when the column is dropped, so restore them from a backup if they are needed.

## Out of scope

- Showing or editing the phone on the warehouse pages.
- Changing the phone of a warehouse that already exists.
- Replacing the paper list of warehouse phone numbers.
