# End to end checks for issue-237 (PR 242)

The app was running at http://127.0.0.1:3000. Each request was sent with a signed-in admin session from the review log. No screenshots were taken: no criterion needs a page.

| Criterion | Request | Result | Evidence |
|---|---|---|---|
| 1 | GET /api/warehouses?city=Millbrook | Pass | 200, Main warehouse only |
| 2 | GET /api/warehouses?city= millbrook  | Pass | 200, same list as city=Millbrook |
| 3 | GET /api/warehouses?city=Nowhere | Pass | 200, empty list (also city=Mill: 200, empty list) |
| 4 | not sent | Pass by test | test/warehouses.test.ts, "lists the Main warehouse with its id, name and city" |
| 5 | not checked | Unverified | Needs a person to check on real tablets |
| 6 | GET /api/warehouses?city= | Pass | 200, full list, same as without city |

Requests made: 6 (all to the app at the ready address, all answered 200).
