# Plan: the number of shipped orders of a warehouse (issue-245)

Staff and admin accounts get one number per warehouse with one request: how many of its orders have shipped. Customers cannot read it, and no page shows it.

## Tasks

### Task 1: The planner gets the number of shipped orders of one warehouse in one call

One request gives the planner the number of orders shipped from one warehouse. Draft, placed and cancelled orders are not counted. A warehouse with no orders gets 0. An unknown warehouse gets the usual "not found". Staff and admin accounts may read the number; a customer is refused; a signed-out caller gets the sign-in error. The tests of this task cover all five acceptance criteria.

The new address is `GET /api/warehouses/:id/order-count`.

Files:
- Create `test/warehouse-order-count.test.ts`
- Modify `src/warehouses/store.ts`
- Modify `src/warehouses/routes.ts`

Steps:

1. Write the failing test first. Create `test/warehouse-order-count.test.ts`. Copy the set-up of `test/order-warehouse.test.ts` and `test/warehouse-by-id.test.ts`:
   - A warehouse "East" with city "Harwick" is made through `POST /api/warehouses`, as `test/order-warehouse.test.ts` does.
   - A product comes from `newProduct`, and "East" gets stock of it with `stockIn(app.db.pool, productId, 'East', 100)`. "East" must hold the stock, because placing picks the first warehouse by name that holds the whole order, and "East" sorts before "Main".
   - One customer is made once, with `POST /api/customers` and the `CUSTOMER` fixture, and every order below is made with `POST /api/orders` and that customer's `customerId`. This avoids the `newOrder` helper of `test/helpers/orders.ts`, which makes a new customer on each call.
   - Lines are added with `POST /api/orders/:id/lines`, and the orders are placed with `POST /api/orders/:id/place`. Each placed order then answers `warehouseName: 'East'`.
   - Two orders are shipped with `POST /api/orders/:id/ship` and the body `SHIPMENT`.
   - One order is placed and left placed.
   - One order is placed and then cancelled. Make the call with `send(app, 'POST', `/api/orders/${id}/cancel`, token)` from `test/helpers/access.ts`, where `token` comes from `adminSession(app)` (`test/helpers/app.ts`). Use the admin token, because a staff account may not cancel a placed order (`src/orders/store.ts`, `cancelOrder`). `send` takes no body here, so the cancel needs none. The `getWith` helper of `test/warehouse-by-id.test.ts` is GET-only and is not used.
   - One order stays a draft, with no lines.
   - Tests to write:
     a. The count of "East" is 2 after the setup above: the two shipped orders only. Expected answer: status 200 and body `{ "count": 2 }`.
     b. A new warehouse "West" with no orders answers `{ "count": 0 }`.
     c. An unknown id, `999999`, answers 404 with error code `not_found`.
     d. A staff account answers 200 for "East". Create it with `createAccount(app.db.pool, 'staff-count@helper.example.com', hash, 'staff', null)` and `createSession`, as `test/warehouse-by-id.test.ts` does. The email must be new: the helper's accounts are `staff@helper.example.com` and `admin-N@helper.example.com`, and account emails are unique in any letter case.
     e. A customer account answers 403 with error code `not_allowed`. Create it with `createAccount(app.db.pool, 'count-customer@example.com', hash, 'customer', <the customerId of step 1>)` and `createSession`, as `test/warehouse-by-id.test.ts` does.
     f. A signed-out caller (`startApp({ session: false })`) answers 401.
   - Run `bash scripts/test.sh`. Expected: the new tests a, b and d fail, because the route does not exist yet and answers 404 (the answer for an unknown path). Tests c, e and f pass before the change as well, because an unknown path gets the same answers for them; they guard the behaviour. Test d must fail before the change, so it is the check that the route exists. The other tests of the suite pass.

2. Count the shipped orders in the store. In `src/warehouses/store.ts`, add `countShippedOrders(pool, id)`. It runs one query: `SELECT count(*) AS count FROM orders WHERE warehouse_id = $1 AND status = 'shipped'`, and returns `Number` of the value, because the database returns a count as text.

3. Add the route. In `src/warehouses/routes.ts`, add `GET /api/warehouses/:id/order-count` after `GET /api/warehouses/:id`. Its handler first calls `getWarehouse(pool, id)`, so an unknown id gets the same 404 `not_found` as `GET /api/warehouses/:id`. Then it answers `{ json: { count } }` with `countShippedOrders`. Do not set `customerAllowed`, so the access gate in `src/app.ts` refuses a customer with 403 `not_allowed`.

4. Run `bash scripts/test.sh`. Expected: all tests pass, including the new file.

Commit message: `Count the shipped orders of a warehouse over the API`

### Task 2: The API reference lists the new count and who may read it

The API reference describes the new count, its answer, who may read it, and the errors it can give.

Files:
- Modify `docs/api.md`

Steps:

1. In `docs/api.md`, in the "## Orders" table, add a row after the row of `GET /api/warehouses/:id` (line 191), in the same form. It says: the route returns `{ "count": n }`, the number of orders shipped from the warehouse; an unknown or malformed id answers 404 `not_found`; admin and staff accounts may read it; a customer account gets 403 `not_allowed`.
2. In the "## Errors" table, add `GET /api/warehouses/:id/order-count` to the Calls column of the `not_found` row (after `GET /api/warehouses/:id`) and to the Calls column of the `not_allowed` row.
3. No existing test pins the warehouse rows of `docs/api.md`, or the text of the `not_found` and `not_allowed` rows beyond a `toContain` or a start-of-row match. These tests read `docs/api.md` and stay right: `test/docs.test.ts`, `test/orders.test.ts` and `test/orders-csv.test.ts` (the "## Orders" section, and the `POST /api/orders` row), `test/order-warehouse-read.test.ts` (the `GET /api/orders/:id/warehouse` row), `test/returns-csv.test.ts` (one line), `test/accounts.test.ts` (the Errors rows `sign_in_required` and `not_allowed` by start of row, and the `not_allowed` row by its `| \`not_allowed\` | 403 |` prefix) and `test/admin-accounts.test.ts` (the "## Accounts" section, which the new row does not lie in). Adding text to the end of a Calls cell keeps all of them.
4. Run `bash scripts/test.sh`. Expected: all tests pass.

Commit message: `Document the shipped-order count of a warehouse`

### Task 3: The change builds and every test passes

Files: none.

Steps:

1. Run `bash scripts/test.sh`. Expected: the type check, the tests and the invoice-service tests all pass.
2. Run `npm run build`. Expected: it passes.

## Acceptance criteria map

- Criterion 1 (the count is shipped orders of that warehouse, with `count`): Task 1, tests a and step 2.
- Criterion 2 (draft, placed and cancelled not counted): Task 1, test a (the setup holds a draft, a placed and a cancelled order).
- Criterion 3 (a warehouse without orders answers 0): Task 1, test b.
- Criterion 4 (an unknown id answers 404 `not_found`): Task 1, test c and step 3; Task 2 documents it.
- Criterion 5 (staff and admin may read; customer 403; signed-out 401): Task 1, tests d, e and f; Task 2 documents it.

## Existing tests that a change of answers would break

The change adds one route and changes no answer of an existing route. No warehouse, order or customer answer gets a field, so no test that compares whole answers with `toEqual` breaks. The typed route lists in `test/access-gate.test.ts` stay right, because the new route is neither open nor customer-allowed; the sign-in-required check of that file covers the new route on its own.
