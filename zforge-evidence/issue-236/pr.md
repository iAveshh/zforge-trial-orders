# Keep the opening hours of a warehouse

## Why

Drivers stand at a closed gate, because nobody can look up when a warehouse is open. The warehouse page now shows the opening hours of each warehouse. Hours are set when a warehouse is added through the API.

## What changed

Each warehouse now keeps its opening hours, and the warehouse page shows them.

- A warehouse can be added with opening hours of up to 60 characters. Blank or missing hours are stored as empty text; a value that is not text is refused.
- The three warehouse answers of the API include the hours.
- The page of a warehouse shows its hours under the piece count, or "Opening hours: not given" when none are set.
- Warehouses that existed before keep empty hours.
- The API documentation names the new field.

## How verified

The project test command (type check and the full test suite) and the build both pass on the final code. Nothing was checked by hand in a running app.

- AC1: Test "answers empty hours for undefined" in warehouse-hours.test.ts - passed
- AC2: Test "stores, returns and lists" in warehouse-hours.test.ts - passed
- AC3: the refusal tests of "adding a warehouse with opening hours" in warehouse-hours.test.ts - passed
- AC4: Test "lists hours as the empty text for Main and for a warehouse added without hours" in warehouse-hours.test.ts, and test "answers a staff account with the warehouse" in warehouse-by-id.test.ts - passed
- AC5: Test "shows the hours under the piece count, before the table" in warehouse-hours-page.test.ts - passed
- AC6: Test "gives existing warehouses, and inserts that do not name it, empty opening hours" in warehouse-hours-migration.test.ts - passed
- AC7: Test "shows "not given" when the warehouse has no hours" in warehouse-hours-page.test.ts - passed
- AC8: Read the warehouses section of docs/api.md - passed

## Risk and rollback

- Existing warehouses are safe: the migration adds one column with an empty default, and the server runs it at startup, before the new code.
- The answers of the API gain a field. A client that compares whole answers needs the new field.
- **Not checked:** the warehouse page was not opened in a running browser. The tests check its HTML only.
- **To undo:** revert the code and keep the migration file. The column stays and is ignored by the old code, so no data needs restoring. Removing the column later takes a new migration.

## Out of scope

- Changing the form on the warehouse page.
- Changing the opening hours of an existing warehouse.
- Checking the format of the hours.
- The shared handling of an empty value for the phone number, which predates this change.
