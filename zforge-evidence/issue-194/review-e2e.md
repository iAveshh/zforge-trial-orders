# End to end

Checked on the running app as staff, with `review http` and `review burst`.

- AC1: pass. `POST /api/customers` with a phone: 201 with the trimmed phone; `GET /api/customers` returns it.
- AC2: pass. Without `phone` and with a blank one: 201, `phone` is `""`. The empty string was not sent to the API here; a passing test covers it.
- AC3: pass. 41 characters: 400 `invalid_input`, no customer added. 40 characters with spaces around them: 201.
- AC4: pass. The form has an optional Phone input. `POST /customers` with a number and with an empty phone: 303 and stored. With 41 characters: 400, no customer added. A missing `phone` was not sent through the form here; a passing test covers it.
- AC5: pass. `GET /customers` has the Phone column, and markup in a phone is escaped.
- AC6: not exercised on the app, which starts with an already migrated database. Shown by passing tests.
- AC7: not exercised on the app, because the import is a command and not a page or an API call. Shown by passing tests.

Also checked: `GET /api/customers` answers 403 to a customer account. A burst of 40 `POST /api/customers` gave 40 times 201 and 40 stored rows.

`review-e2e-1.png` shows only the sign-in page, because the screenshot command has no session. The customers page was checked in its HTML, not by eye.
