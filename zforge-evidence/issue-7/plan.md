# Plan: customer page with orders (issue-7, PR #15)

Spec: `zforge-evidence/issue-7/spec.md` (approved as it stands). Tier: medium.
Commands the plan uses: `bash scripts/test.sh` (test command, which also runs the type check) and `npm run build` (build command). `bash scripts/install.sh` is the install command and is run only if dependencies are missing.
The spec's open questions are settled as the spec writes them: all order statuses are shown, and a non-numeric id gives "Not found".

Acceptance criteria (AC) are numbered as in the spec, 1 to 13.

Each task writes its tests first, sees them fail, implements, and sees them pass before its commit, so every commit leaves the tree green.

## Task 1: the customer page, its orders query and its route (AC1 to AC6, AC8, AC9, AC10)

Files:
- Create: `test/customer-page.test.ts`
- Modify: `src/orders/store.ts`
- Modify: `src/customers/routes.ts`

Steps:
1. Write `test/customer-page.test.ts`. Use `startApp` from `test/helpers/app.ts`, `CUSTOMER` from `test/helpers/fixtures.ts`, `newProduct` and `placedOrder` from `test/helpers/orders.ts`. Do not use `newOrder` for several orders: it creates a new customer on every call. For several orders of one customer, post one customer with `POST /api/customers` and then several `POST /api/orders` with that `customerId`, as `newOrder` does for one order. Import `MAX_ID` from `src/http/input.ts`.
   Cover:
   - AC1 to AC3: `GET /customers/<id>` returns 200 and `text/html`; the page contains the name, the email, and the address with the non-empty parts joined by ", " (`addressLine2` is empty in `CUSTOMER`, so it must not leave a stray ", ").
   - AC4: the customer has three orders created in turn; the order links on the page appear newest first (check the order of the `/orders/<id>` hrefs).
   - AC5: a second customer with a different name and email has its own order; the first customer's page does not contain that order's link. Use different names and emails so neither page can match both.
   - AC6: each order link on the page is `href="/orders/<order id>"`.
   - AC8: a customer with no orders gets status 200 and the sentence "This customer has no orders."
   - Escaping: a customer named `<b>Ann</b>` shows `&lt;b&gt;Ann&lt;/b&gt;` and no `<b>Ann</b>` on the page.
   - AC9: `GET /customers/999999` (no such customer) returns 404 and the "Not found" page.
   - AC10: `GET /customers/abc`, `/customers/0`, `/customers/01` and `/customers/${MAX_ID + 1}` each return 404 with the "Not found" reply and no 500.
2. Run `bash scripts/test.sh`. Expected: the AC1 to AC6, AC8 and escaping tests FAIL, because the route does not exist yet and `GET /customers/<id>` returns 404. The AC9 and AC10 tests already PASS before any change, because the router and the existing not-found reply already give 404 for these; they are regression checks, not red tests. All other existing tests PASS.
3. Implement in `src/orders/store.ts`: after `listOrders`, add
   ```ts
   export async function listOrdersOfCustomer(pool: pg.Pool, customerId: number): Promise<OrderSummary[]> {
     return (await pool.query(`${SUMMARY} WHERE o.customer_id = $1 ORDER BY o.created_at DESC, o.id DESC`, [customerId])).rows;
   }
   ```
4. Implement in `src/customers/routes.ts`:
   - Imports: `findCustomer` from `./store.js`; `listOrdersOfCustomer` and `type OrderSummary` from `../orders/store.js`; `notFound` from `../http/errors.js`.
   - A local `day` helper, `(date: Date) => date.toISOString().slice(0, 10)`, as in `src/orders/pages.ts`.
   - `customerPage(customer: Customer, orders: OrderSummary[]): Html` using `layout('Customer', ...)`:
     - A `<dl>` with Name, Email and Address (the non-empty parts of addressLine1, addressLine2, city, postcode and country, joined with ", ").
     - An `<h2>Orders</h2>`. When `orders` is empty, `<p>This customer has no orders.</p>`.
     - Otherwise a `<div class="table"><table>` with the markup of `ordersPage` in `src/orders/pages.ts`, with columns Order, Status, Created, Delivery; the Order cell is `<a href="/orders/${order.id}">#${order.id}</a>`.
     - Every value goes through the `html` helper.
   - A route, placed right after `GET /customers`:
     ```ts
     {
       method: 'GET',
       path: '/customers/:id',
       handle: async ({ pool, id }) => {
         const customer = await findCustomer(pool, id);
         if (!customer) throw notFound('Customer');
         return { page: customerPage(customer, await listOrdersOfCustomer(pool, id)) };
       },
     },
     ```
5. Run `bash scripts/test.sh`. Expected: all tests in `test/customer-page.test.ts` PASS, and the existing tests still PASS.

Commit message: `Show each customer on a page with their orders (issue-7)`

## Task 2: link the customer names on the customers list (AC7)

Files:
- Modify: `test/customer-page.test.ts`
- Modify: `src/customers/routes.ts` (`customersPage`)

Steps:
1. Add a test: after creating a customer, `GET /customers` contains `href="/customers/<id>"` for that customer. Expected before the change: FAIL.
2. In `customersPage`, wrap the name text in an anchor: `<td class="name"><a href="/customers/${customer.id}">${customer.name}</a></td>`. The name keeps `class="name"` on the `<td>`.
3. Run `bash scripts/test.sh`. Expected: all tests PASS. The existing "adds a customer from the form" and "escapes a name on the page" tests check text that is still present inside the anchor, so they should pass unchanged. If one fails only because of the new markup, change only that assertion.

Commit message: `Link customer names on the customers list to their page (issue-7)`

## Task 3: verify the rest is unchanged (AC11, AC12, AC13)

Files: none changed.

Steps:
1. Run `bash scripts/test.sh`. Expected: PASS for all tests, including `test/orders.test.ts` (the `/orders` list and order pages) and `test/catalogue.test.ts` (`/api/customers` and the POST routes).
2. Run `npm run build`. Expected: passes.

No commit: nothing changes in this task.

## Acceptance criteria map

| AC | Task |
|----|------|
| 1, 2, 3, 4, 5, 6, 8 | 1 |
| 7 | 2 |
| 9, 10 | 1 (regression checks; they pass before the change too) |
| 11, 12, 13 | 3 |

## Notes for the build

- No schema change, no migration, no new dependency, and no change to `src/http/router.ts`, `src/http/input.ts` or `src/app.ts`.
- Do not commit `zforge-evidence/**` changes by hand; the workflow persists the evidence.
- Local services: the tests run with `ZFORGE_DB_HOST`, `ZFORGE_DB_PORT` and `ZFORGE_DB_URL` set. Use the database as the existing tests do; do not start services or hard-code these values.
