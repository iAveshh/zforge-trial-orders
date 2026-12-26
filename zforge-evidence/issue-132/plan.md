# Plan: get one order by its id (issue-132)

Spec: `zforge-evidence/issue-132/spec.md`. Two tasks, in order; each leaves the tree green. No migration, no new query or store function.

Commands (no others): `bash scripts/install.sh` once before the first run, `bash scripts/test.sh` (type check, all tests), `npm run build`. The database variables `ZFORGE_DB_*` are already set in the environment.

Criteria: 1, 2, 3, 4 are Task 1; 5 is Task 2.

## Task 1: `GET /api/orders/:id`

Files: create `test/orders-read.test.ts`; change `src/orders/routes.ts`, `test/access-gate.test.ts`, `test/access-customer.test.ts`.

1. Write the failing test `test/orders-read.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send, setupWorld, stopWorld, UNKNOWN_ID, type World } from './helpers/access.js';
import { adminSession } from './helpers/app.js';
import { newOrder, placedOrder, SHIPMENT } from './helpers/orders.js';

const NOT_FOUND = { error: { code: 'not_found', message: 'Order not found' } };

describe('GET /api/orders/:id', () => {
  let world: World;
  let admin: string;
  let staff: string;

  beforeAll(async () => {
    world = await setupWorld();
    admin = await adminSession(world.app);
    const { pool } = world.app.db;
    const id = await createAccount(pool, 'reader@staff.example.com', await hashPassword('staff-secret'), 'staff', null);
    staff = await createSession(pool, id);
  });

  afterAll(async () => {
    await stopWorld(world);
  });

  /** The answer for an admin and for staff, checked to be the same 200 body. */
  async function readOrder(id: number) {
    const asAdmin = await send(world.app, 'GET', `/api/orders/${id}`, admin);
    const asStaff = await send(world.app, 'GET', `/api/orders/${id}`, staff);
    expect(asAdmin.status).toBe(200);
    expect(asStaff.status).toBe(200);
    expect(asStaff.json).toEqual(asAdmin.json);
    return asAdmin.json;
  }

  it('answers a draft with its lines, and no shipment or invoice', async () => {
    const { app, product } = world;
    const order = await newOrder(app);
    const added = (await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 2 })).json;
    const read = await readOrder(order.id);
    expect(read).toEqual(added);
    expect(read.shipment).toBeNull();
    expect(read.invoiceId).toBeNull();
    expect(read.lines).toHaveLength(1);
  });

  it('answers a shipped order as the ship call did, then with the id of its invoice', async () => {
    const { app, product } = world;
    const placed = await placedOrder(app, product.id);
    const shipped = await app.post(`/api/orders/${placed.id}/ship`, SHIPMENT);
    expect(shipped.status).toBe(200);
    expect(await readOrder(placed.id)).toEqual(shipped.json);

    const invoice = (await app.post(`/api/orders/${placed.id}/invoice`)).json;
    const read = await readOrder(placed.id);
    expect(read.invoiceId).toBe(invoice.id);
    expect(read.invoiceNumber).toBe(invoice.number);
  });

  it('answers an unknown id 404 not_found', async () => {
    for (const token of [admin, staff]) {
      const answer = await send(world.app, 'GET', `/api/orders/${UNKNOWN_ID}`, token);
      expect(answer.status).toBe(404);
      expect(answer.json).toEqual(NOT_FOUND);
    }
  });

  it('answers a customer its own order, and another customer’s order as an unknown one', async () => {
    const { app, a, b } = world;
    const own = await send(app, 'GET', `/api/orders/${a.shipped}`, a.token);
    expect(own.status).toBe(200);
    expect(own.json).toEqual(await readOrder(a.shipped));

    const foreign = await send(app, 'GET', `/api/orders/${b.shipped}`, a.token);
    const unknown = await send(app, 'GET', `/api/orders/${UNKNOWN_ID}`, a.token);
    expect(foreign.status).toBe(404);
    expect(foreign.json).toEqual(NOT_FOUND);
    expect(unknown.status).toBe(404);
    expect(foreign.text).toBe(unknown.text);
  });

  it('answers 401 sign_in_required without a session', async () => {
    const answer = await send(world.app, 'GET', `/api/orders/${world.a.shipped}`);
    expect(answer.status).toBe(401);
    expect(answer.json.error.code).toBe('sign_in_required');
  });
});
```

2. In `test/access-gate.test.ts` add `'GET /api/orders/:id',` to `CUSTOMER_TYPED` (before `'GET /api/orders/:id/returns'`) and rename the test `has exactly the ten customer routes of the spec` to `has exactly the eleven customer routes of the spec`. In `test/access-customer.test.ts` add `'GET /api/orders/:id',` to `CUSTOMER_LIST` at the same place.
3. Run `bash scripts/test.sh`. Expected: fails. The draft, shipped, unknown-id and customer tests of `orders-read.test.ts` fail (the route does not exist; an unmatched path says `Page not found`, not `Order not found`), as does the eleven-routes test of `access-gate.test.ts`. The no-session test already passes.
4. Implement: in `orderRoutes` of `src/orders/routes.ts`, after the `/api/orders.csv` route, add (`assertOrderOf` and `getOrder` are already imported):

```ts
  {
    method: 'GET',
    path: '/api/orders/:id',
    customerAllowed: true,
    handle: async ({ pool, id, account }) => {
      await assertOrderOf(pool, account, id);
      return { json: await getOrder(pool, id) };
    },
  },
```

5. Run `bash scripts/test.sh` (expected: passes) and `npm run build` (expected: passes).
6. Commit: `issue-132: read one order with GET /api/orders/:id`.

## Task 2: describe the call in `docs/api.md`

Files: change `test/docs.test.ts`, `docs/api.md`.

1. Append the failing test to `test/docs.test.ts`:

```ts
describe('documentation of reading one order', () => {
  const call = '`GET /api/orders/:id`';
  const lineStarting = (start: string) => API.split('\n').find((line) => line.startsWith(start)) ?? '';

  it('describes the call, allows it to a customer and names it in the error rows', () => {
    expect(lineStarting(`| ${call} |`)).not.toBe('');
    expect(lineStarting('Access rule.')).toContain(call);
    expect(lineStarting('| `not_found` |')).toContain(call);
    expect(lineStarting('| `internal_error` |')).toContain(call);
  });
});
```

2. Run `bash scripts/test.sh`. Expected: fails only in this new test.
3. Edit `docs/api.md`:
   - Orders table: add as the first row, above `POST /api/orders`: ``| `GET /api/orders/:id` | none | returns one order. A customer may read only its own orders; an unknown id, or for a customer another customer's order, answers 404 `not_found` |``
   - Access rule paragraph: replace `` `GET /api/orders.csv` and `GET /api/orders/:id/returns` `` with `` `GET /api/orders.csv`, `GET /api/orders/:id` and `GET /api/orders/:id/returns` ``.
   - Errors table, `not_found` row: add `` `GET /api/orders/:id` (order), `` before `` `POST /api/orders/:id/lines` (order or product) ``.
   - Errors table, `internal_error` row: add `` `GET /api/orders/:id`, `` after `` `GET /api/orders.csv`, ``.
4. Run `bash scripts/test.sh` (expected: passes) and `npm run build` (expected: passes).
5. Commit: `issue-132: document GET /api/orders/:id`.
