# End to end: GET /api/warehouses/:id

The app was running at http://127.0.0.1:3000 and was checked over the API (`review http`). No screenshots were needed: the change is an API route.

## Criterion 1: the answer has id, name and city. PASS

- `GET /api/warehouses/1` with an admin session: 200, `{"id":1,"name":"Main","city":"Millbrook"}`.

## Criterion 2: an unknown id gets 404 not_found. PASS

- `GET /api/warehouses/999999` with an admin session: 404, `not_found`, "Warehouse not found".
- `GET /api/warehouses/abc` with an admin session: 404, `not_found`.
- `GET /api/warehouses/2147483648` (just above the largest accepted id) with an admin session: 404, `not_found`. No 5xx.

## Criterion 3: admin and staff read it, customers get 403. PASS

- `GET /api/warehouses/1` with a staff session: 200, same body as admin.
- `GET /api/warehouses/1` with a customer session: 403, `not_allowed`.
- `GET /api/warehouses/1` with no session: 401, `sign_in_required`.

## Passed and failed

- Passed: 7 checks (listed above).
- Failed: 0.
