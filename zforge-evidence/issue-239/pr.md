# Let an admin correct a warehouse's city and phone

## Why

A warehouse moved, and its city could only be corrected by changing the database directly. An admin can now correct the city and phone through the API.

## What changed

An admin can now change the city and phone of a warehouse with one API call, and gets back the warehouse as the read call shows it.

- Only an admin can make the change. Staff and customer accounts are refused, and nothing changes.
- The city and phone follow the same rules as adding a warehouse: the city is required and at most 100 characters, and the phone is optional and at most 40 characters.
- A missing phone clears the stored phone to empty text.
- A name sent in the request is ignored, so the name of the warehouse stays the same.
- An unknown or malformed warehouse id answers "not found", and a refused request changes nothing.

## How verified

- The full test suite passed, and the build passed.
- AC1: Test "lets an admin change the city and phone, and answers the warehouse as the read does" in warehouse-update.test.ts - passed
- AC2: Tests "refuses a missing, empty or blank city with 400 invalid_input and changes no row", "accepts a city of 100 characters and refuses one of 101" and "refuses a phone of 41 characters or a phone that is a number, and changes no row" in warehouse-update.test.ts - passed
- AC3: Test "ignores a name in the request, and the name stays Main" in warehouse-update.test.ts - passed
- AC4: Tests "refuses a staff account with 403 not_allowed and changes no row" and "refuses a customer account with 403 not_allowed and changes no row" in warehouse-update.test.ts - passed
- AC5: Test "answers 404 not_found for an unknown id or a malformed id, for an admin" in warehouse-update.test.ts - passed
- The existing staff-session test (test/staff-session.test.ts) now skips the warehouse update call (PUT /api/warehouses/:id) in its staff-and-admin comparisons, because that call is admin-only by design; warehouse-update.test.ts checks it instead.

Not run by hand: the warehouse pages in the web interface, which this change does not touch.

## Risk and rollback

- Any admin can change the city and phone of any warehouse. The phone is a business contact number, not personal data.
- The cross-site check that already refused writes from other sites now covers this call too. It also covers unknown calls made with the same method, which now answer "The request came from another site" instead of "not found" when the origin is foreign.
- **Not checked:** a real browser sending a cross-site request. The tests set the origin header themselves, and the session cookie's same-site setting is the second guard. Two admins saving the same warehouse at the same moment is also not tested: the last save wins.
- **To undo:** revert the commits. No database migration is involved, so the stored cities and phones stay as they were set.

## Out of scope

- The warehouse pages in the web interface.
- Changing the name of a warehouse.
- Creating or deleting warehouses.
- A history of earlier cities and phones.
