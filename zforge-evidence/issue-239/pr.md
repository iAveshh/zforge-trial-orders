# Let an admin correct a warehouse's city and phone over the API

## Why

A warehouse has moved, and its city could only be fixed by changing the database by hand. An admin can now correct the city and phone of a warehouse through the API.

## What changed

Admins can now correct a warehouse's city and phone through the API, and get it back in the single-warehouse form.

- Only an admin can make the change. Staff and customer accounts get 403 `not_allowed` and nothing changes.
- A request from another site is refused, the same way it is for a new warehouse.
- The city and phone follow the rules for adding a warehouse: the city is required and up to 100 characters, the phone is up to 40 characters.
- A missing phone clears the stored phone to empty text.
- The name is ignored, so a warehouse keeps its name. An unknown id answers 404.

## How verified

- AC1: Test "lets an admin change the city and phone, and answers the warehouse as the read does" in warehouse-update.test.ts - passed
- AC2: Test "refuses a missing, empty or blank city with 400 invalid_input and changes no row" and test "refuses a phone of 41 characters or a phone that is a number, and changes no row" in warehouse-update.test.ts - passed
- AC3: Test "ignores a name in the request, and the name stays Main" in warehouse-update.test.ts - passed
- AC4: Test "refuses a staff account with 403 not_allowed and changes no row" and test "refuses a customer account with 403 not_allowed and changes no row" in warehouse-update.test.ts - passed
- AC5: Test "answers 404 not_found for an unknown id or a malformed id, for an admin" in warehouse-update.test.ts - passed

The full test suite and the build pass on the final code. The origin refusal, a non-JSON body from a staff account, and the 100 and 101 character city are covered by tests in the same file.

The existing staff test now skips the new PUT call. `warehouse-update.test.ts` checks that call instead.

## Risk and rollback

- Any admin can change the city and phone of any warehouse. The phone is a business contact number, not personal data.
- Nothing is stored in a new format and no migration is added.
- The stored phone is cleared when a request leaves the phone out. The spec proposed this default for its open question, and no PR comment answers that question.
- **Not checked:** the warehouse pages of the web app are unchanged, and nobody has tried the origin refusal from a real browser. No signed-in request was sent to the running app; the automated tests cover the signed-in rules instead. Nobody has run a load test for two admins changing one warehouse at once.
- **To undo:** reverting the code removes the route, so no one can change a warehouse this way. Reverting does not restore the old city or phone, because no history is kept. Any city or phone changed through the new call stays as it was set, and must be corrected by hand if it needs to go back.

## Out of scope

- The warehouse pages in the web app stay as they are.
- The name of a warehouse cannot be changed.
- Creating and deleting warehouses are not changed.
- No history of earlier cities or phones is kept.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
