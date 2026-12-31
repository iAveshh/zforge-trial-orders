# Plan: the warehouse of an order over the API (issue-238)

The driver app gets the warehouse of one order in one call: its id, name, city and phone. Nothing else changes. The order answers and the warehouse list stay as they are.

Decision taken from the spec: an order that is not placed yet has no warehouse, so its call answers 404 `not_found` with the message `Warehouse not found`.

## Tasks

### Task 1: The driver app reads the warehouse of an order in one call

The new call answers the warehouse of a placed order to admin and staff accounts. A customer is refused, and an unknown order gets the same not-found answer as the order itself.

Files:
- Create: `test/order-warehouse-read.test.ts`
- Modify: `src/orders/routes.ts`

Steps:
1. Write the test file first. Use `startApp` from `test/helpers/app.ts` and the helpers `newProduct`, `newOrder`, `stockIn`, `SHIPMENT` from `test/helpers/orders.ts`. Add a warehouse `East` with `POST /api/warehouses` (`name`, `city`), give it stock with `stockIn`, then add a line and place the order from it. Cover these cases:
   - Admin, placed order: `GET /api/orders/:id/warehouse` answers 200. The body has exactly the keys `id`, `name`, `city`, `phone` and equals the warehouse that `placed.json.warehouseId` names (acceptance criterion 1).
   - Admin, draft order (never placed): 404, `error.code` `not_found`, `error.message` `Warehouse not found` (spec decision).
   - Unknown order (`UNKNOWN_ID` from `test/helpers/access.ts`): the error body equals the error body of `GET /api/orders/<UNKNOWN_ID>` (criterion 2).
   - Staff account: create one with `createAccount(pool, email, await hashPassword(...), 'staff', null)` and `createSession`, the same way `customerParty` in `test/helpers/access.ts` does it. It gets 200 with the same body for a placed order (criterion 3).
   - Customer account: `setupWorld()` from `test/helpers/access.ts`, then `GET /api/orders/<a.placed>/warehouse` and `<b.placed>` with `a.token` both answer 403 with `error.code` `not_allowed` (criterion 4). Use `refusedNotAllowed` from the same helper.
   - Run `bash scripts/test.sh`. Expected: the new cases fail, because the route does not exist yet.
2. Add the route to `src/orders/routes.ts`, next to `GET /api/orders/:id`. Import `getWarehouse` from `../warehouses/store.js`. Do not mark it `customerAllowed`:
   ```ts
   {
     method: 'GET',
     path: '/api/orders/:id/warehouse',
     handle: async ({ pool, id }) => {
       const { warehouseId } = await getOrder(pool, id);
       if (warehouseId === null) throw notFound('Warehouse');
       return { json: await getWarehouse(pool, warehouseId) };
     },
   },
   ```
   `getOrder` already throws `notFound('Order')` for an unknown id, so the error matches `GET /api/orders/:id`. The router refuses a customer with 403 `not_allowed` before the handler runs.
3. Run `bash scripts/test.sh`. Expected: all tests pass, the new ones included.
4. Commit: `Read the warehouse of an order over the API (issue-238)`.

Existing tests that this task checks, with no change needed:
- `test/access-gate.test.ts` and `test/helpers/access.ts` walk every route from `buildRoutes()`. Without a session the new route answers 401, and for a customer it answers 403 `not_allowed`, since it is not in the customer list of `test/access-customer.test.ts`.
- `test/access-customer.test.ts` keeps its `CUSTOMER_LIST` unchanged. The new call is not in it, so the customer refusal is what that test expects.
- No answer of an order, a warehouse or a list gets a new field, so no `toEqual` test of such an answer breaks. The project note on whole-answer tests does not apply to this change.

### Task 2: The API document lists the warehouse call with its access rule

The reader of `docs/api.md` finds the new call in the Orders table, with who may read it.

Files:
- Modify: `docs/api.md`
- Modify: `test/order-warehouse-read.test.ts`

Steps:
1. Add a test to `test/order-warehouse-read.test.ts` that reads `docs/api.md` and expects a row in the Orders table that starts with ``| `GET /api/orders/:id/warehouse` `` and names the 404 `not_found` and the 403 `not_allowed` answers. Run `bash scripts/test.sh`. Expected: this test fails.
2. In `docs/api.md`, add this row to the Orders table directly after the row of `GET /api/orders/:id` (line 186):
   ```
   | `GET /api/orders/:id/warehouse` | none | returns the warehouse the order ships from, with its `id`, `name`, `city` and `phone`. An order not placed yet answers 404 `not_found` (`Warehouse not found`); an unknown order answers the same 404 as `GET /api/orders/:id`. Admin and staff accounts may read it; a customer account gets 403 `not_allowed` |
   ```
3. Run `bash scripts/test.sh`. Expected: all tests pass. `test/docs.test.ts` and the other doc tests check named sections and rows, not the number of rows, so they still pass.
4. Commit: `Document the order warehouse call in the API document (issue-238)`.

### Task 3: The project builds

The change must also build, not only pass its tests.

Steps:
1. Run `npm run build`. Expected: it passes with no errors.
2. If it fails, fix the type error in `src/orders/routes.ts` and commit the fix. Expected after the fix: the build passes and `bash scripts/test.sh` still passes.

## Acceptance criteria

1. `GET /api/orders/:id/warehouse` answers 200 with `id`, `name`, `city`, `phone` of the order's warehouse. Task 1.
2. An unknown order gets the same 404 as `GET /api/orders/:id`. Task 1.
3. Admin and staff accounts get the answer for any order. Task 1.
4. A customer gets 403 `not_allowed`, also for its own order. Task 1.
5. `docs/api.md` lists the call in the Orders table. Task 2.

## Not in this change

- No migration. The order already stores its warehouse (`db/migrations/012_order_warehouse.sql`).
- No change to `GET /api/orders/:id`, `GET /api/orders`, the warehouse list or `GET /api/warehouses/:id`, or to the web pages.
