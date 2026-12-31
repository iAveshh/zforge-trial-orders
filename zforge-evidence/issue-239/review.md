# Review: an admin can correct a warehouse's city and phone

The change does what the ticket asks. No finding is open.

## Each acceptance criterion has a passing test

- AC1: an admin's change saves the city and phone and answers the warehouse in the read's form. Test "lets an admin change the city and phone, and answers the warehouse as the read does" in warehouse-update.test.ts, passed.
- AC2: the city and phone rules match the add-warehouse rules, and a refused request changes nothing. Tests "refuses a missing, empty or blank city" and "accepts a city of 100 characters and refuses one of 101", passed.
- AC3: a name in the request is ignored. Test "ignores a name in the request, and the name stays Main", passed.
- AC4: a staff or customer account gets 403 and nothing changes. Tests "refuses a staff account with 403 not_allowed" and "refuses a customer account with 403 not_allowed", passed.
- AC5: an unknown or malformed id gets 404. Test "answers 404 not_found for an unknown id or a malformed id", passed.

## Edge cases checked

- A body that is not JSON: 400 for staff too, because the body is read before the admin check.
- A phone sent as a number: 400, nothing changes.
- A blank phone: stored as empty text.
- A malformed id such as `abc` or `01`: 404.
- A PUT from another site, to a real or an unknown path: 403 foreign_origin, nothing changes.

## Checks of the diff against the plan

- The plan said the answer has four fields. The code also returns the opening hours, because main added that field to the warehouse read after the plan was written. The code keeps it, so the answer matches the read. The tests expect it. Resolved: kept what main brought.
- The origin check now covers PUT, as planned. Unknown PUT paths with a foreign origin now answer 403 instead of 404, as the plan says.
- The staff-session test has the one admin-only exception the plan asked for, with a comment that names it.
- The documentation rows and the sentence about the origin check were updated as planned.
- The documentation sentence on the 403 said a staff or customer account gets 403 for any body. Your own test shows a body that is not JSON gets 400 first. Resolved: the sentence now says "with a valid body".
- No unrelated file changed. No migration was added. No protected file changed.

## Quality

- The diff adds no dead code that I could find.
- The update function runs one UPDATE with the id, city and phone passed as parameters.

Open findings: none.
