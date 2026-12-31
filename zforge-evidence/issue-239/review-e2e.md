# End to end checks: warehouse update (issue-239, PR 243)

The app ran at http://127.0.0.1:3000. Checks were sent with `review http` and `review burst`. No screenshot was taken: the change adds an API call and changes no page.

| # | Check | Request | Result |
|---|---|---|---|
| 1 | Baseline: admin reads the warehouse list | GET /api/warehouses | pass: 200, Main in Millbrook |
| 2 | AC1: admin changes city and phone | PUT /api/warehouses/1 | pass: 200 with id, name, city, phone, hours |
| 3 | AC3: admin sends a name | PUT /api/warehouses/1 with name 'Other' | pass: 200, name stays Main |
| 4 | AC4: staff changes a warehouse | PUT /api/warehouses/1 with a staff cookie | pass: 403 not_allowed |
| 5 | AC4: customer changes a warehouse | PUT /api/warehouses/1 with a customer cookie | pass: 403 not_allowed |
| 6 | AC5: unknown id | PUT /api/warehouses/999999 | pass: 404 not_found |
| 7 | AC2: city of 101 characters | PUT /api/warehouses/1 | pass: 400 invalid_input |
| 8 | AC2: phone of 41 characters | PUT /api/warehouses/1 | pass: 400 invalid_input |
| 9 | AC2: read back after the refusals | GET /api/warehouses/1 | pass: city and phone unchanged |
| 10 | Cross-site PUT with an admin session | PUT /api/warehouses/1 with Origin evil.example | pass: 403 foreign_origin |
| 11 | Load: 20 concurrent PUTs | review burst, two bodies, times 10 | pass: all 200, ready URL under 35 ms |

AC4 is also shown by a passing test (test/warehouse-update.test.ts, 'refuses a staff account with 403 not_allowed and changes no row').

Passed: 11. Failed: 0.
