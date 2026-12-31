# Let an admin correct a warehouse's city and phone over the API

## Why

A warehouse has moved, and its city could only be fixed by changing the database by hand. An admin can now correct the city and phone of a warehouse through the API.

## What changed

Admins can now correct a warehouse's city and phone through the API. The answer has the same form as reading one warehouse.

- Only an admin can make the change. Staff and customer accounts get 403 `not_allowed`, and nothing changes.
- A request from another site is refused, as it already is for adding a warehouse.
- The city and phone follow the rules for adding a warehouse: the city is required and up to 100 characters, and the phone is up to 40 characters.
- A missing phone clears the stored phone to empty text.
- The name is ignored, so a warehouse keeps its name. An unknown id answers 404.

## How verified

The recorded test run passed, and the build passed. zforge runs the tests again on the final code after this run.

- AC1: Test "lets an admin change the city and phone, and answers the warehouse as the read does" in warehouse-update.test.ts - passed
- AC2: Test "refuses a missing, empty or blank city with 400 invalid_input and changes no row" in warehouse-update.test.ts - passed
- AC3: Test "ignores a name in the request, and the name stays Main" in warehouse-update.test.ts - passed
- AC4: Test "refuses a staff account with 403 not_allowed and changes no row" in warehouse-update.test.ts - passed
- AC5: Test "answers 404 not_found for an unknown id or a malformed id, for an admin" in warehouse-update.test.ts - passed

Scope of AC4 and AC5: a staff account that sends a body that is not JSON gets 400 `invalid_input`, and a staff account that names an unknown id gets 403 `not_allowed`. Both follow the approved spec.

Not verified by hand: the origin refusal from a real browser, and a signed-in request to the running app. The automated tests cover both.

The earlier deploy covers older code. The pre-deploy check covers the final code.

The existing staff test now skips the new PUT call. The admin-only rule for that call is checked in warehouse-update.test.ts.

## Risk and rollback

- Any admin can change the city and phone of any warehouse. The phone is a business contact number, not personal data.
- Nothing is stored in a new format, and no migration is added.
- The stored phone is cleared when a request leaves the phone out. The spec proposed this default, and no comment answers the question.
- **Not checked:** the warehouse pages of the web app are unchanged. Nobody has tried the origin refusal from a real browser. Nobody has run a load test for two admins changing one warehouse at once. The update is one single-row write, so the last write wins.
- **To undo:** reverting the code removes the route, so no one can change a warehouse this way. Reverting does not restore the old city or phone, because no history is kept. A city or phone changed through the new call stays as it was set, and must be corrected by hand if it needs to go back.

## Out of scope

- The warehouse pages in the web app stay as they are.
- The name of a warehouse cannot be changed.
- Creating and deleting warehouses are not changed.
- No history of earlier cities or phones is kept.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
