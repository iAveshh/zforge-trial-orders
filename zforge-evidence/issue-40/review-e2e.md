# End to end checks (issue-40, PR 55)

App checked at http://127.0.0.1:3000 with `review http` and `review screenshot`.

| # | Request | Criterion | Result | Evidence |
|---|---|---|---|---|
| 1 | GET /api/warehouses (before any create) | 2, 3 | pass: 200, one row Main/Millbrook | response |
| 2 | POST /api/warehouses {North, Eastford} | 4 | pass: 201 with id 2 | response |
| 3 | GET /api/warehouses (after create) | 3, 4 | pass: 200, Main then North | response |
| 4 | POST {Main, Eastford} | 5 | pass: 409 name_taken | response |
| 5 | POST {main, Eastford} | 5 | pass: 409 name_taken | response |
| 6 | POST {MAIN, Eastford} | 5 | pass: 409 name_taken | response |
| 7 | POST {city only} | 6 | pass: 400 invalid_input, Name is required | response |
| 8 | POST {name '   ', Eastford} | 6 | pass: 400 invalid_input, Name is required | response |
| 9 | POST {South, ''} | 6 | pass: 400 invalid_input, City is required | response |
| 10 | POST {name of over 100 characters, Eastford} | 7 | pass: 400 invalid_input, too long | response |
| 11 | GET /api/warehouses (after refused requests) | 5, 6 | pass: still two rows, no row added | response |
| - | screenshot /api/warehouses | 3, 4 | saved as review-e2e-1.png, shows Main and North | review-e2e-1.png |

Not sent over the network: the missing-city and whitespace-only-city cases (criterion 6) and the exact-100-character case (criterion 7). Both are covered by the trusted test results (test-output.txt), which passed.

Criterion 8 (docs/api.md) and criterion 9 (type check and build) were checked by reading the file and the trusted test results, not by the app.

No warehouse HTML page exists in this change, so the browser check is the JSON list.

Result: 11 passed, 0 failed.
