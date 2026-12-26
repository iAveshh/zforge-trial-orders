# End to end

The import is a command with no page or API route, so the app cannot run it. Through the app I checked what the import shares with it: the customer rules (`readCustomer`), the insert (`addCustomer`) and who can read customers. The command itself is shown by zforge's passing test run. No screenshots were taken.

## Checked on the running app

| Criterion | Request | Answer | Result |
|---|---|---|---|
| 2 | `POST /api/customers` without a name | 400 `Name is required`, the reason the import prints | pass |
| 2 | `POST /api/customers` with email `tidewater.example.com` | 400 `Email must be an address such as name@example.com` | pass |
| 5 | `POST /api/customers` with a comma, quotes, `ü` and `ß`, then `GET /api/customers` | 201, listed unchanged | pass |
| 6 | `POST /api/customers` with a 21-character postcode | 400 `Postcode is too long (at most 20 characters)` | pass |

These show the shared rules, not the import's own handling of a file.

## Not possible on the app, shown by tests

- 1 and 3: `test/customers-import-command.test.ts` runs the command twice on the sample.
- 4: `test/customers-import.test.ts`, emails compared without regard to case. The API still accepts a known email, as the spec's risks say.
- 7: both import test files, bad files.
- 8: `test/customers-import.test.ts`, two imports at once, at function level.

## Other checks

- Burst of 20 `POST` and 20 `GET /api/customers`: 20 x 201 and 20 x 200, slowest 100 ms, all 20 rows read back.
- `GET /api/customers`: 200 for admin and staff, 403 for a customer account.
