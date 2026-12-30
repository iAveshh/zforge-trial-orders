# End to end: issue-222 (warehouse phone)

The app ran at http://127.0.0.1:3000. Requests were sent with the admin session from the review log.

| # | Criterion | Request | Answer | Result |
|---|-----------|---------|--------|--------|
| 1 | Optional phone up to 40, non-text refused | GET /api/warehouses (baseline) | 200, phone `""` on Main | pass |
| 2 | Empty phone stored as `""` | POST /api/warehouses, no phone | 201, `"phone":""` | pass |
| 3 | List shows phone | GET /api/warehouses | 200, phone on all warehouses | pass |
| 4 | POST answer shows phone | POST /api/warehouses, phone `01632 960123` | 201, phone in body | pass |
| 1 | 40-character phone accepted | POST /api/warehouses, 40 characters | 201 | pass |
| 1 | Numeric phone refused | POST /api/warehouses, phone `5` | 400 `invalid_input` | pass |
| 5 | Existing warehouse shows `""` | GET /api/warehouses | Main (id 1) phone `""` | pass |
| 6 | 41-character phone refused, nothing added | POST /api/warehouses, 41 characters, then GET | 400 `invalid_input`; list has no new warehouse | pass |
| load | Concurrent saves | burst of 20 POST /api/warehouses, same name | 1 × 201, 19 × 409, no 5xx | pass |
| 7 | Docs show phone | docs/api.md lines 140, 142, 148 | read in the file | pass (by code) |

Browser screenshots were not taken: the warehouse pages do not show the phone, and the criteria are about the API.
