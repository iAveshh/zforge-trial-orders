# Read one warehouse over the API

## Why

The driver app loads the whole warehouse list just to show one warehouse. It can now ask for one warehouse directly.

## What changed

The driver app can read one warehouse with a single request. The answer holds the warehouse's id, name, city and phone number.

- Admin and staff accounts can read a warehouse this way. Customer accounts are refused.
- An unknown or malformed id gets the same "not found" answer as the warehouse page.
- The answer includes the phone number, as the warehouse list already does. The ticket's example shows three fields; this is the one difference.
- The API reference lists the new call and its possible errors.
- The warehouse pages and the other warehouse calls are unchanged.

## How verified

- AC1: Test "answers an admin or staff account with the id, name, city and phone of a known warehouse" - passed
- AC2: Test "answers 404 not_found for an unknown id" - passed
- AC3: Test "refuses a customer account with 403 not_allowed" - passed

The full test suite and the build passed on the final code. The security review of the change found no issue.

## Risk and rollback

Low risk: one read-only route and one entry in the API reference. No data is changed and no migration is needed.

- **Not checked:** the 404 test checks the error code, not the page's wording. The page and the new route share the same lookup. Formatting of the changed files was not run.
- **To undo:** remove the new route and its entry in the API reference. No data needs restoring.

## Out of scope

- The warehouse pages.
- Creating, listing and transferring warehouses.
- New roles or access rules.
