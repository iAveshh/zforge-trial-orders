# End to end

The import is a command with no page or API route, so the running app cannot run it, and the review may not run it itself. Through the app this round exercised the code the import shares with `POST /api/customers` (`readCustomer`, `addCustomer`), signed in as staff. The import itself is shown by the tests in zforge's own passing test run. No screenshots were taken: the change alters no page.

| Criterion | In the app | Result |
|---|---|---|
| 1 | Not reachable through the app | by test |
| 2 | `POST /api/customers` with the data of sample line 6: 400 `Name is required`; of line 7: 400 `Email must be an address such as name@example.com` | pass (shared rules only) |
| 3 | Not reachable through the app | by test |
| 4 | Not reachable through the app; the form and the API accept a repeated email by design | by test |
| 5 | `POST /api/customers` with quotes, a comma, `ü` and `ß`: 201, and `GET /api/customers` lists them unchanged | pass (storage only, not the CSV reading) |
| 6 | `POST /api/customers` with a 21-character postcode: 400 `Postcode is too long (at most 20 characters)` | pass (shared rules only) |
| 7 | Not reachable through the app | by test |
| 8 | Not reachable through the app | by test |

Also checked:

- Burst of 20 `POST` and 20 `GET /api/customers` at once: 20 x 201, 20 x 200, slowest 89 ms; all 20 rows were read back. The ready URL took at most 62 ms during the burst (one probe).
- `GET /api/customers` with the customer session: 403 `not_allowed`.
