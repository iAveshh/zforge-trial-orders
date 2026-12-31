# Correct the city and phone of a warehouse over the API (issue-239, #239)

## Problem

A warehouse has moved. Its city can only be corrected by changing the database directly. An admin needs to correct the city and phone of a warehouse through the API.

## Goals

- An admin can change the city of a warehouse through the API.
- An admin can change the phone of a warehouse through the API.
- The answer shows the warehouse the same way the single-warehouse read does.
- Anyone else who tries the change is refused, and nothing changes.

## Non-goals

- The warehouse pages in the web interface stay as they are.
- The name of a warehouse cannot be changed. A name sent in the request is ignored.
- Creating and deleting warehouses are not changed.
- No history of earlier cities or phones is kept.

## Design

- Add a `PUT /api/warehouses/:id` route in `src/warehouses/routes.ts`. It is not open to customer accounts: the route has no customer flag, so the access rule refuses it with 403 `not_allowed`.
- This is the first `PUT` route in the code. The route type in `src/http/router.ts` allows only `GET` and `POST` today, so its method type gains `PUT`. The request log already knows `PUT`.
- The origin check in `src/app.ts` (line 191) runs for `POST` only. It is extended to `PUT`, so the new route is checked the same way: a request whose `Origin` names another site is refused with 403 `foreign_origin` before any other check. Existing routes are not affected, since none of them is a `PUT` route. Unknown `PUT` paths with a foreign origin now answer 403 `foreign_origin` instead of 404, as `POST` paths already do.
- The handler refuses any account that is not an admin with 403 `not_allowed`. The check sits in the handler, as the account routes do, because staff accounts can reach the route.
- `city` and `phone` are read with `readText` from `src/http/input.ts`, with the same limits as `readWarehouse` in `src/warehouses/store.ts`: `city` at most 100 characters and required, `phone` at most 40 characters and optional. The name is not read at all, so `readWarehouse` is not reused.
- A new function `updateWarehouse` in `src/warehouses/store.ts` runs one `UPDATE` of `city` and `phone` for the given id. It returns `id`, `name`, `city` and `phone`. When no row matches, it throws `notFound('Warehouse')`.
- The answer is the updated warehouse with status 200, in the same shape as `GET /api/warehouses/:id`. No field is added to the answer, so the whole-answer tests of warehouses keep their meaning (`test/warehouses.test.ts`, `test/warehouse-by-id.test.ts`, `test/warehouse-phone.test.ts`).
- Order of the checks: the origin check first, then the body is read for every caller (so a body that is not JSON answers 400 `invalid_input` for a staff account too), then the admin check, then the body rules, then the lookup of the id. A refused request therefore changes no row. For a valid body, AC4 holds: a staff or customer session gets 403 `not_allowed`.
- Update `docs/api.md`: add the call to the Warehouses section, and add `PUT /api/warehouses/:id` to the calls named in the `foreign_origin`, `invalid_input`, `too_large`, `not_found`, `not_allowed`, `sign_in_required` and `internal_error` rows of the Errors table. Also say in the Errors text that the origin and body checks run first for `PUT` as well as `POST`.
- Existing tests that pin the documentation still pass with these additions. `test/accounts.test.ts` (lines 671 to 723) finds each Errors row by its first characters and checks that it contains a given call with `toContain`; it compares no full list, so a PUT call in a row does not fail it. `test/docs.test.ts`, `test/admin-accounts.test.ts`, `test/orders.test.ts`, `test/orders-csv.test.ts` and `test/returns-csv.test.ts` use the same kind of check on their own calls. None of them pins the Warehouses section. `test/access-gate.test.ts` counts the customer routes; this route adds none.
- The test helper in `test/helpers/app.ts` has `get` and `post` only. The new test copies the pattern of `getWith` in `test/warehouse-by-id.test.ts`: a `fetch` with a `session` cookie, here with `method: 'PUT'` and a JSON body. The helper is not changed.
- Add `test/warehouse-update.test.ts` for the five acceptance criteria. It also has one case that is not an acceptance criterion: a `PUT` with a foreign `Origin` answers 403 `foreign_origin` and changes nothing.
- `test/access-gate.test.ts` sends every spelling of every route through `rawRequest`, which takes any method. The new `PUT` route joins that walk without a code change.
- No database migration is added. No protected file is changed.

## Alternatives

- Use `PATCH` and accept only the fields sent. Not chosen: the ticket asks for `PUT`, and both fields are sent together.
- Let staff accounts change a warehouse too. Not chosen: the ticket says only an admin may do it.
- Add a field to the web warehouse page. Not chosen: the ticket puts the pages out of scope.

## Acceptance criteria

1. `PUT /api/warehouses/:id` with `city` and `phone` changes both fields and answers 200 with the warehouse, in the same form as `GET /api/warehouses/:id`.
2. The `city` and `phone` rules are those of `POST /api/warehouses`, and a refused request changes nothing.
3. A `name` in the request is ignored, and the name of the warehouse stays the same.
4. Only an admin may make the change. A staff or customer session is refused with 403 `not_allowed`, and nothing changes.
5. An id that names no warehouse answers 404 `not_found`.

## Risks and rollback

- Any admin can change the city and phone of any warehouse. The phone is a business contact number of at most 40 characters, not personal data. No secret is stored or shown.
- The origin check protects the new `PUT` route the same way as the `POST` routes, because this change extends it to `PUT` (see Design). A request from a sibling site on the same domain is the case `SameSite=Lax` does not stop, so the origin check is the main guard. The session cookie is also set with `SameSite=Lax` (`src/accounts/cookie.ts`, line 17), which is a second, browser-side guard for cross-site requests. Widening the origin check to other methods is a separate decision for the whole app, not for this change.
- Two admins changing the same warehouse at once: the last write wins. This is the normal behaviour of a single-row update.
- The ticket text holds no request to change rules, gates or config. Nothing in it is followed.
- Rollback: no migration and no stored data format changes. A plain revert of the commit removes the route, the store function, the router type change, the origin check for `PUT`, the docs lines and the new test file. The database keeps the cities and phones that were set, and the old code reads them unchanged.

## Assumptions

- A staff account may read a warehouse but may not change it, because the ticket says only an admin may do it.
- The body is read before the session check for every route, so a staff or customer request with a body that is not JSON answers 400 `invalid_input`, and an oversized one 413 `too_large`, before the 403. AC4 holds for a request with a valid body.
- For an admin, an unknown id answers 404 `not_found` (AC5). For a staff account the admin refusal comes first, so an unknown id answers 403 `not_allowed`.
- The Errors table prose on account calls and the call table row for `GET /api/warehouses/:id` are unchanged; the change adds the `PUT` call to the Warehouses section and the rows named in Design only.
- A customer account is refused by the route rules, with 403 `not_allowed`, as for every other route it may not call.
- A successful change answers 200, not 201, because no new warehouse is created.
- A malformed id, such as `abc` or `01`, answers 404 `not_found`, as the read route does.
- The ticket's "Links and context" is empty, so the spec rests on the ticket text and the code of the warehouse routes.

## Open questions

- Should a request without phone clear the phone? **If you approve:** yes, a missing phone is stored as empty text, as the POST rule gives. If you want the stored phone kept when the field is left out, that is the answer instead.
