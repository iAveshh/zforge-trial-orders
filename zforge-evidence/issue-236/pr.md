# Keep the opening hours of a warehouse (issue-236)

## Why

Drivers stand at a closed gate, because nobody can look up when a warehouse is open. This change lets staff record and see the opening hours of each warehouse.

## What changed

Planned, not built yet:

- A warehouse gets an opening-hours text of up to 60 characters. Warehouses that exist already get the empty text.
- The three warehouse answers of the API show the hours.
- The page of one warehouse shows the hours, or "Opening hours: not given" when there are none.
- The API documentation names the new field.

## How verified

Not built yet. The plan: add tests for the API, the page and the migration, following the tests of the warehouse phone number, and run the project test command. Tests that compare whole warehouse answers get the new field.

## Risk and rollback

A new migration adds one column with a default, so existing rows are safe. The server runs it at startup, before the new code.

A plain revert of the commit would delete the migration file. That is a wrong rollback. To roll back, revert the code and keep the migration file. Undoing the column later takes a new migration.

## Out of scope

- Changing the form on the warehouse page.
- Changing the opening hours of an existing warehouse.
- Checking the format of the hours.
