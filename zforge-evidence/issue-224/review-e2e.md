# End to end: issue-224, read one warehouse (review round 2)

The app ran at http://127.0.0.1:3000. Each acceptance criterion was checked with `review http` (api). No screenshots were needed: the change adds no page.

| Criterion | Request sent | Result | Pass or fail |
|---|---|---|---|
| 1. Answers with id, name, city | `GET /api/warehouses/1` as admin | 200, `{"id":1,"name":"Main","city":"Millbrook","phone":""}` | pass (phone is extra; see decision f-1) |
| 2. Unknown id gets the warehouse page's 404 not_found | `GET /api/warehouses/999999` as admin | 404 `not_found`, "Warehouse not found" | pass |
| 3. Admin and staff read it; customer gets 403 not_allowed | `GET /api/warehouses/1` as admin, staff, customer, and with no session | admin 200, staff 200, customer 403 `not_allowed`, no session 401 `sign_in_required` | pass |

Also sent, for the malformed-id rule in the spec: `GET /api/warehouses/abc` as admin, answered 404 `not_found` ("Page not found"), as the spec describes.

Burst: not sent. A read-only single-row lookup has no write path to stress.
