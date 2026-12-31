# End to end: warehouse city and phone over the API

The app ran at http://127.0.0.1:3000 (the ready URL answered). The check used the review sessions from the app log and changed only the throwaway review database. No page was in scope, so no screenshot was taken.

| # | Criterion | Request | Result | Pass or fail |
|---|---|---|---|---|
| 1 | Admin changes city and phone; answer is the warehouse as the read shows it | `PUT /api/warehouses/1` (admin) | 200; matches `GET /api/warehouses/1` | pass |
| 2 | City and phone rules; a refused request changes nothing | `PUT /api/warehouses/1` with empty city (admin) | 400 `invalid_input`; row unchanged on read-back | pass |
| 3 | A name in the request is ignored | `PUT /api/warehouses/1` with `name` 'Other' (admin) | 200; name stays 'Main' | pass |
| 4 | Only an admin may change; staff and customer refused, nothing changes | `PUT /api/warehouses/1` (staff, then customer) | 403 `not_allowed` both; row unchanged | pass |
| 5 | Unknown id answers 404 `not_found` | `PUT /api/warehouses/999999` (admin) | 404 `not_found` | pass |
| — | Concurrent writes (load) | 20 concurrent `PUT /api/warehouses/1` (admin) | all 200; slowest 107 ms; ready URL 50 ms during | pass |
| — | Cross-site request is refused | `PUT /api/warehouses/1` with `Origin: http://evil.example` (admin) | 403 `foreign_origin`, nothing changed | pass |

Evidence: the request answers above, read from the review command output. No file was saved under `zforge-work/e2e/` by this run.
