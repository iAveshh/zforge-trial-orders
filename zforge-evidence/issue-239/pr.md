# Let an admin correct a warehouse's city and phone

An admin can now fix a warehouse's city and phone through the API in one call. Nobody else can, and a refused call changes nothing.

## Why

A warehouse moved, and its city could only be changed by editing the database directly. Admins need to correct the city and phone without that step.

## What changed

Admins get the ability to change a warehouse's city and phone through the API.

- A new call changes the city and phone of one warehouse and returns the warehouse in the same form as the existing read.
- Only an admin can make the change. Staff and customer accounts are refused and nothing changes.
- The name is ignored if sent. An unknown or malformed warehouse id answers not found.
- A request from another site is refused for this call too, as it already is for creating a warehouse.
- The API document lists the new call and its errors.

## How verified

- AC1: Test "lets an admin change the city and phone, and answers the warehouse as the read does" - passed
- AC2: Test "refuses a missing, empty or blank city with 400 invalid_input and changes no row" - passed
- AC2: Test "accepts a city of 100 characters and refuses one of 101" - passed
- AC2: Test "refuses a phone of 41 characters or a phone that is a number, and changes no row" - passed
- AC3: Test "ignores a name in the request, and the name stays Main" - passed
- AC4: Test "refuses a staff account with 403 not_allowed and changes no row" - passed
- AC5: Test "answers 404 not_found for an unknown id or a malformed id, for an admin" - passed

The full test suite passed, and the build passed. A review and a security review of the diff found no open issue.

**Not checked:** the origin rule and the session cookie were not tried in a real browser. The tests send the requests directly, so no test shows how a browser treats the cookie across sites.

## Risk and rollback

- Any admin can change the city and phone of any warehouse. The phone is a business contact number, not personal data.
- **Not checked:** see the note under How verified.
- **To undo:** revert the commit. No database change is made, so the cities and phones that were set stay as they are.

## Out of scope

- The warehouse pages in the web interface stay as they are.
- The name of a warehouse cannot be changed.
- Creating and deleting warehouses are not changed.
- No history of earlier cities or phones is kept.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
