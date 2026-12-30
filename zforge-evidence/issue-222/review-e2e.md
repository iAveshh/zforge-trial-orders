# End to end: warehouse phone (issue-222)

The app ran at http://127.0.0.1:3000 (ready at /health). Requests were sent as the review admin account with `review http`. No screenshots were taken: the warehouse pages are out of scope for this change, and the criteria are API checks.

| # | Request | Result | Pass or fail |
|---|---------|--------|--------------|
| 1 | GET /api/warehouses (before) | 200; Main has phone "" (criterion 5) | pass |
| 2 | POST /api/warehouses, phone "  01632 960123  " | 201; phone "01632 960123" (criteria 1, 4) | pass |
| 3 | POST /api/warehouses, phone of 41 characters | 400 invalid_input, "Phone is too long (at most 40 characters)" (criterion 6) | pass |
| 4 | POST /api/warehouses, phone 5 (a number) | 400 invalid_input, "Phone must be text" (criterion 1) | pass |
| 5 | POST /api/warehouses, no phone | 201; phone "" (criterion 2) | pass |
| 6 | GET /api/warehouses (after) | 200; three warehouses, each with phone; refused add not listed (criteria 3, 6) | pass |

Criterion 7 (docs/api.md) was checked by reading the change, not by a request; see findings.json.

Evidence files: none (no screenshots). Passed: 6. Failed: 0.
