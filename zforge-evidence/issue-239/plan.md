# Plan: correct the city and phone of a warehouse over the API (issue-239)

An admin can correct a warehouse's city and phone with one API call. Nobody else can, and a refused call changes nothing.

A missing phone in the request clears the stored phone to empty text. This is the default that the owner approved.

Each task writes its tests first and leaves the tree green when they pass.

### Task 1: A cross-site change request is refused, as a cross-site add is

A browser sends a `PUT` from another site, and the app refuses it before anything else runs.

Files:
- `test/warehouse-update.test.ts` (new): first cases. Send `PUT /api/warehouses/<Main id>` with `origin: 'http://evil.example'` and a JSON body, using a `fetch` helper with `method: 'PUT'`. Expect 403 `foreign_origin` and no changed row. Send a `PUT` with the same origin to the unknown path `/api/nope`. Expect 403 `foreign_origin`. Make the helper with `fetch`, as `getWith` does in `test/warehouse-by-id.test.ts`, because `test/helpers/app.ts` has no `put`. Do not change that helper.
- `src/app.ts`, line 191: `if (method === 'POST' && isForeign(request))` becomes `if ((method === 'POST' || method === 'PUT') && isForeign(request))`. Change the comment above `isForeign` (line 86) from "every POST" to "every POST and PUT".
- Check: `test/access-gate.test.ts` and `test/access-customer.test.ts` send `PUT` with no origin header, so they are not affected.
- Verify: `bash scripts/test.sh` passes.
- Commit: `Check the origin of a PUT request as of a POST`.

### Task 2: Only an admin can change a warehouse, and an admin's change is saved

The route exists, and only an admin can reach it. Staff and customer accounts are refused with 403.

Files:
- `test/warehouse-update.test.ts`: first admin case. Use `adminSession(app)` from `test/helpers/app.ts` for every admin request, because a staff run signs the helper in as staff. Send `PUT /api/warehouses/<Main id>` with `city` and `phone`. Expect 200 and an answer of `{ id, name: 'Main', city, phone }`, equal to what a `GET` returns. Add staff and customer cases: each gets 403 `not_allowed`, and the row does not change. Make the staff account with `createAccount(..., 'staff', null)` and `createSession`, and the customer account as in `test/warehouse-by-id.test.ts`.
- `src/http/router.ts`, line 31: the `Route` type's `method` becomes `'GET' | 'POST' | 'PUT'`.
- `src/warehouses/store.ts`: add `updateWarehouse(pool, id, { city, phone })`. It runs one `UPDATE warehouses SET city, phone WHERE id` and returns `id, name, city, phone`. When no row matches, it throws `notFound('Warehouse')`.
- `src/warehouses/routes.ts`: add `{ method: 'PUT', path: '/api/warehouses/:id' }`. The handler first checks `account?.role === 'admin'`. Otherwise it throws `AppError(403, 'not_allowed', 'Only an admin can change a warehouse')`. Then it reads `city` and `phone` and calls `updateWarehouse`. The route has no `customerAllowed` flag, so the access rule refuses customers too.
- `test/staff-session.test.ts`: this test sends every route, in every spelling, with a staff session and fails on any 403 that is not admin-only. The new route's `PUT` answers 403 to staff, so it would fail. Add the admin-only case `(attempt.method === 'PUT' && WAREHOUSE_UPDATE.test(plain))` with `const WAREHOUSE_UPDATE = /^\/api\/warehouses\/\d+$/`, next to `SWITCH`. Update the comment at lines 7 and 8 and the title at line 50, which say only the accounts page and POST /api/accounts are admin-only. This edit must be in the same commit as the route, or the test breaks.
- Verify: `bash scripts/test.sh` passes.
- Commit: `Let an admin change a warehouse through the API`.

### Task 3: A city or phone that breaks the rules changes nothing

The rules are those of `POST /api/warehouses`: city required and at most 100 characters; phone optional and at most 40 characters.

Files:
- `test/warehouse-update.test.ts`: admin cases, each made with `adminSession(app)`. A missing, empty or blank city answers 400 `invalid_input`. A city of 101 characters answers 400, and one of 100 is accepted. A phone of 41 characters, or a phone that is a number, answers 400. Each refused case leaves the row as it was, checked in the database. A request without `phone` stores `''`.
- `src/warehouses/routes.ts`: the handler reads `city` with `readText(fields, 'city', 'City', { max: 100 })` and `phone` with `readText(fields, 'phone', 'Phone', { max: 40, optional: true })`, both from `src/http/input.ts`. The handler's order is: admin check, then these field rules, then the lookup of the id in `updateWarehouse`. The JSON parse of the body runs in `src/app.ts` for every caller, before any of that. So a body that is not JSON answers 400 for staff too; the field rules run only after the admin check.
- Verify: `bash scripts/test.sh` passes.
- Commit: `Refuse a bad city or phone in the warehouse update`.

### Task 4: A name in the request is ignored, and an unknown id answers 404

The name stays the same. An admin gets 404 for an unknown id. A staff account gets 403 first.

Files:
- `test/warehouse-update.test.ts`: admin cases, each made with `adminSession(app)`. A request with `name: 'Other'` keeps the name `Main`. A `PUT` to id `999999` answers 404 `not_found`. A malformed id such as `abc` or `01` answers 404 `not_found`. A staff session with an unknown id answers 403 `not_allowed`.
- `src/warehouses/routes.ts` and `src/warehouses/store.ts`: the code of Task 2 already does this. `name` is never read, and only `updateWarehouse` throws the 404. Change the code only if a case fails.
- Verify: `bash scripts/test.sh` passes.
- Commit: `Ignore the name in a warehouse update and answer 404 for an unknown id`.

### Task 5: The API document lists the new call and its errors

Files:
- `docs/api.md`, the Warehouses section (around line 141): add a paragraph for `PUT /api/warehouses/:id`. Say that only an admin may call it, that city and phone change while the name is ignored, what the limits are, and that the answer has the form of `GET /api/warehouses/:id`. Say a staff or customer account gets 403 `not_allowed`.
- `docs/api.md`, the Errors table (around lines 316 to 322): add `PUT /api/warehouses/:id` to the calls of the rows `invalid_input`, `too_large`, `foreign_origin`, `not_found`, `not_allowed`, `sign_in_required` and `internal_error`.
- `docs/api.md`, the Errors text and the `not_found` row, which say that for a `POST` the origin and body checks run first: change "a `POST`" to "a `POST` or `PUT`".
- Existing tests: `test/accounts.test.ts` (lines 671 to 723) finds each row by its first characters and checks it with `toContain`, so an extra call in a row does not fail it. No test pins the sentence about the origin check. `test/docs.test.ts` does not pin the Warehouses section.
- Verify: `bash scripts/test.sh` passes.
- Commit: `Document the warehouse update call and its errors`.

### Task 6: The whole change builds and passes

- Run `bash scripts/test.sh`. Every test passes, including `test/access-gate.test.ts`, `test/staff-session.test.ts`, `test/access-customer.test.ts`, `test/request-log.test.ts`, `test/docs.test.ts` and `test/accounts.test.ts`.
- Run `npm run build`. It passes.
- No commit: this task only checks.

## Checks against the repository

- No migration is added. The change needs no data format change, so no migration number is used.
- No whole-answer test is broken. The answer has the same four fields as the read (`id`, `name`, `city`, `phone`), and no field is added. `test/warehouses.test.ts`, `test/warehouse-by-id.test.ts` and `test/warehouse-phone.test.ts` keep their meaning.
- Every test that walks all routes was checked: `test/access-gate.test.ts` and `test/access-customer.test.ts` already expect 401 or 403 for the new route, and `test/staff-session.test.ts` needs the one change in Task 2.
- Road: the change is high risk, so it takes the normal road. The `road.maxLines` and `road.maxFiles` limits in the facts apply only to a small ticket, so they do not cap this change.
- Protected files are not changed: `zforge.yaml`, `.zforge/**`, `.claude/**`, `.github/**`, `AGENTS.md` and `CLAUDE.md`.
- `test/helpers/app.ts` is not changed.
