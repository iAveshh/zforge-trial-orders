# End to end checks

Requests were sent to the running app with the staff try-out session, unless noted.

- Criterion 1: pass. `POST /api/customers` with a phone answered 201 with it, trimmed; `GET /api/customers` returned it.
- Criterion 2: pass. Without `phone`, and with a blank one: 201 with `phone` `""`. The empty string was not sent to the API live; a passing test covers it.
- Criterion 3: pass. 41 characters: 400 `invalid_input`, no customer added. 40 characters with spaces around them: 201.
- Criterion 4: pass. The form has an optional Phone input. `POST /customers` with a number and with an empty one: 303, stored as expected. 41 characters: 400, no customer added. A missing `phone` was not sent live; a passing test covers it.
- Criterion 5: pass. `GET /customers` shows the Phone column; `<b>1</b>` is escaped.
- Criterion 6: not exercised live, because the review database starts with every migration applied. Shown by the migration test and the empty phone tests.
- Criterion 7: not exercised live, because the import is a command and not a route. Shown by the import tests.

Also checked:

- A customer account gets 403 on `GET /api/customers`.
- 40 customers added at once: all 201, 40 rows stored.
- The request log holds no phone number.

`review-e2e-1.png` shows only the sign-in page: the screenshot command has no session. The customers page was checked from its HTML, so its visual layout was not checked.
