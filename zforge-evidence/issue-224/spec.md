# Read one warehouse over the API (issue-224, #224)

## Problem

The driver app loads the whole warehouse list just to show one warehouse.

## Goals

- The driver app can get one warehouse with a single request, by its id.
- The answer shows the warehouse's id, name and city.
- An id that matches no warehouse gets the same "not found" answer as the warehouse page.
- Only the accounts that may read the warehouse list can read one warehouse: admin and staff accounts, not customer accounts.

## Non-goals

- No change to the warehouse pages.
- No change to creating, listing or transferring warehouses.
- No new roles or access rules.

## Design

Add one route, `GET /api/warehouses/:id`, next to the existing `GET /api/warehouses` route in `src/warehouses/routes.ts`.

- The handler calls the existing `getWarehouse` function in `src/warehouses/store.ts` and returns its row as JSON, for example `{ "id": 1, "name": "Main", "city": "Millbrook" }`.
- `getWarehouse` already throws the `not_found` error for an unknown id, the same error the warehouse page `GET /warehouses/:id` uses. No new error code is needed.
- The route does not set `customerAllowed`. The app then answers customer accounts with 403 `not_allowed` (`src/app.ts`, the customer check), and signed-out requests with 401, as for `GET /api/warehouses`. Admin and staff accounts may read it.
- An `:id` that is not a whole number written without leading zeros, from 1 to 2,147,483,647 (`MAX_ID` in `src/http/input.ts`), matches no route in `src/http/router.ts`. So `01` and `abc` are both not found. A signed-in admin or staff account then gets the generic 404 `not_found`, the same as for an unknown id, so `GET /api/warehouses/abc` and `GET /warehouses/abc` answer alike. A signed-out request gets 401 first, as the session check runs before the not-found check in `src/app.ts`.
- Document the route in `docs/api.md`:
  - a row in the endpoint table of `docs/api.md` beside the `GET /api/orders/:id` row, with the same columns as the other rows;
  - the `not_found` and `internal_error` error rows, which name every call that can return them. The new call can return both codes, so it must be listed in both rows.
- Add tests in `test/` (a new file or an existing warehouse API test file) for: a known id read by an admin or staff account (200 with `id`, `name`, `city`), an unknown id (404), a non-numeric id (404), a customer account (403), and a signed-out request (401).
- `test/access-gate.test.ts` already checks every route from `buildRoutes()` in `src/app.ts`, which includes `warehouseRoutes`, for signed-out requests (401). Its test of the customer route list expects exactly the eleven customer routes, so the new route must not be marked for customers. The customer 403 case is covered by the new tests listed above.

## Alternatives

- Filter the list with a query parameter such as `?id=1`. Rejected: the ticket asks for a path `GET /api/warehouses/:id`, which matches the other single-item routes such as `GET /api/orders/:id`.
- Return the warehouse together with its stock counts. Rejected: the ticket asks only for the warehouse fields; stock is available from `GET /api/products/:id/stock`.

## Acceptance criteria

1. `GET /api/warehouses/:id` answers with the fields of the warehouse: `id`, `name` and `city`.
2. An id that names no warehouse gets the same 404 `not_found` error code as the warehouse page.
3. Admin and staff accounts may read `GET /api/warehouses/:id`; customer accounts get 403 `not_allowed`, as they do for `GET /api/warehouses`.

## Risks and rollback

- Low risk: one read-only route and one documentation entry. No data changes and no migration.
- Rollback: remove the route and its documentation entry. Nothing else depends on it.
- The ticket asks for "the same roles as `GET /api/warehouses`". The new route has no access flag of its own, so it gets the app's default rule. A mistake there would expose or hide warehouses. The tests cover customer and signed-out requests.

## Assumptions

- The `:id` in the path is a whole number, as in the other `:id` routes.
- "The same roles" means the default rule that `GET /api/warehouses` has today: admin and staff accounts may read, customer accounts may not.
- The response has only `id`, `name` and `city`, as in the ticket's example.

## Open questions

None.
