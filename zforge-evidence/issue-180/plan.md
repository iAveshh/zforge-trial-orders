# Plan: show the ship date on the order page (issue-180)

Spec: `zforge-evidence/issue-180/spec.md`. Tier: medium.

One task. No migration, query, API, documentation or dependency change. Commands used: `bash scripts/test.sh`, `npm run build` (and `bash scripts/install.sh` only if dependencies are missing). The tests read the database settings from the `ZFORGE_DB_*` variables that are already set; start no service and hard-code no value.

## Task 1: the `Shipped` entry on the order page

Files:

- Create: `test/order-page-ship-date.test.ts`
- Modify: `src/orders/pages.ts` (function `orderPage`, the `order.shipment &&` block)

Acceptance criteria: 1, 2, 3.

### Step 1: write the failing test

Create `test/order-page-ship-date.test.ts`:

```ts
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { send, setupWorld, stopWorld, type World } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

// Half an hour before midnight UTC, on a day that is neither the creation nor the delivery day of the order.
const SHIPPED_AT = '2026-03-05T23:30:00Z';
// The title and the value together, in the shipment group before Carrier.
const ENTRY = /<dt>Shipped<\/dt>\s*<dd>2026-03-05<\/dd>\s*<dt>Carrier<\/dt>/;
// The title only: the returns form of a shipped order has a column headed Shipped.
const TITLE = '<dt>Shipped</dt>';

describe('order page: the ship date of a shipped order', () => {
  let world: World;
  beforeAll(async () => {
    world = await setupWorld();
    await world.app.db.pool.query('UPDATE shipments SET shipped_at = $2 WHERE order_id = $1', [
      world.a.shipped,
      SHIPPED_AT,
    ]);
  });
  afterAll(async () => {
    await stopWorld(world);
  });

  it('shows the UTC day of the shipment to staff', async () => {
    const page = await world.app.get(`/orders/${world.a.shipped}`);
    expect(page.status).toBe(200);
    expect(page.text).toMatch(ENTRY);
  });

  it('shows the same entry to the customer of the order', async () => {
    const page = await send(world.app, 'GET', `/orders/${world.a.shipped}`, world.a.token);
    expect(page.status).toBe(200);
    expect(page.text).toMatch(ENTRY);
  });
});

describe('order page: no ship date without a recorded shipment', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** The page of the order, checked to be in this status, has no Shipped entry. */
  async function expectNoEntry(id: number, status: string) {
    const page = await app!.get(`/orders/${id}`);
    expect(page.status).toBe(200);
    expect(page.text).toMatch(new RegExp(`<dt>Status</dt>\\s*<dd>${status}</dd>`));
    expect(page.text).not.toContain(TITLE);
  }

  it('has no entry for a draft', async () => {
    app = await startApp();
    const draft = await newOrder(app);
    await expectNoEntry(draft.id, 'draft');
  });

  it('has no entry for a placed order', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id);
    await expectNoEntry(order.id, 'placed');
  });

  it('has no entry for a cancelled order', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id);
    await app.post(`/api/orders/${order.id}/cancel`);
    await expectNoEntry(order.id, 'cancelled');
  });

  it('has no entry for a shipped order whose shipment is not recorded', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id);
    await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    await app.db.pool.query('DELETE FROM shipments WHERE order_id = $1', [order.id]);
    await expectNoEntry(order.id, 'shipped');
  });
});
```

### Step 2: run it and see it fail

Run: `bash scripts/test.sh`

Expected: the type check passes; in `test/order-page-ship-date.test.ts` the two tests of "the ship date of a shipped order" fail because the page has no `<dt>Shipped</dt>`. The four tests without a recorded shipment already pass: they guard criterion 3 against the implementation. Every other test file passes. The script stops at the failing tests, so the invoice service tests do not run yet.

### Step 3: implement

In `src/orders/pages.ts`, in `orderPage`, replace

```ts
        ${order.shipment &&
        html`<dt>Carrier</dt>
          <dd>${order.shipment.carrier}</dd>
```

with

```ts
        ${order.shipment &&
        html`<dt>Shipped</dt>
          <dd>${day(order.shipment.shippedAt)}</dd>
          <dt>Carrier</dt>
          <dd>${order.shipment.carrier}</dd>
```

`day` is the file's existing helper (UTC, `YYYY-MM-DD`). Change nothing else.

### Step 4: verify

Run: `bash scripts/test.sh`

Expected: passes (type check, all tests including the six new ones, invoice service tests).

Run: `npm run build`

Expected: passes.

### Step 5: commit

```
git add src/orders/pages.ts test/order-page-ship-date.test.ts
git commit -m "Show the ship date on the order page (#180)"
```

## Acceptance criteria to tests

| Criterion | Test |
|---|---|
| 1. `Shipped` entry with the UTC day, `YYYY-MM-DD` | "shows the UTC day of the shipment to staff" |
| 2. Same entry in the customer view | "shows the same entry to the customer of the order" |
| 3. No entry without a recorded shipment, any status | the four tests of "no ship date without a recorded shipment" |
