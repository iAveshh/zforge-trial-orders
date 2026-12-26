# Plan: show when an order was placed (issue-179)

Spec: `zforge-evidence/issue-179/spec.md`. Tier: medium. One task: a display-only change in `orderPage` with its page tests. No migration, API, CSV, order list or documentation change.

## Task 1: the `Placed` entry on the order page

Files:
- Create `test/order-page-placed.test.ts`
- Modify `src/orders/pages.ts` (`orderPage`, the first `<dl>`, after `Created`)

Covers acceptance criteria 1 to 5.

### Step 1: write the failing tests

Create `test/order-page-placed.test.ts`:

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

const CREATED = /<dt>Created<\/dt>\s*<dd>2026-01-02<\/dd>/;
const PLACED = /<dt>Created<\/dt>\s*<dd>2026-01-02<\/dd>\s*<dt>Placed<\/dt>\s*<dd>2026-03-04<\/dd>/;
const statusIs = (status: string) => new RegExp(`<dt>Status</dt>\\s*<dd>${status}</dd>`);

describe('order page: the date the order was placed', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** Both times late in the UTC day, and on different days, so that a wrong date shows. */
  async function setDates(id: number) {
    await app!.db.pool.query('UPDATE orders SET created_at = $2 WHERE id = $1', [id, '2026-01-02T23:30:00Z']);
    await app!.db.pool.query('UPDATE orders SET placed_at = $2 WHERE id = $1 AND placed_at IS NOT NULL', [
      id,
      '2026-03-04T23:30:00Z',
    ]);
  }

  async function placed() {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id);
    await setDates(order.id);
    return order;
  }

  it('shows Placed after Created on a placed order', async () => {
    const order = await placed();

    const page = (await app!.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(statusIs('placed'));
    expect(page).toMatch(PLACED);
  });

  it('shows Placed after Created on a shipped order', async () => {
    const order = await placed();
    await app!.post(`/api/orders/${order.id}/ship`, SHIPMENT);

    const page = (await app!.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(statusIs('shipped'));
    expect(page).toMatch(PLACED);
  });

  it('has no Placed entry on a draft', async () => {
    app = await startApp();
    const draft = await newOrder(app);
    await setDates(draft.id);

    const page = (await app.get(`/orders/${draft.id}`)).text;
    expect(page).toMatch(statusIs('draft'));
    expect(page).toMatch(CREATED);
    expect(page).not.toContain('<dt>Placed</dt>');
  });

  it('has no Placed entry on an order cancelled as a draft', async () => {
    app = await startApp();
    const draft = await newOrder(app);
    await app.post(`/api/orders/${draft.id}/cancel`);
    await setDates(draft.id);

    const page = (await app.get(`/orders/${draft.id}`)).text;
    expect(page).toMatch(statusIs('cancelled'));
    expect(page).toMatch(CREATED);
    expect(page).not.toContain('<dt>Placed</dt>');
  });

  it('has no Placed entry on an order cancelled after it was placed', async () => {
    const order = await placed();
    await app!.post(`/api/orders/${order.id}/cancel`);

    const row = await app!.db.pool.query('SELECT placed_at FROM orders WHERE id = $1', [order.id]);
    expect(row.rows[0].placed_at).not.toBeNull();
    const page = (await app!.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(statusIs('cancelled'));
    expect(page).toMatch(CREATED);
    expect(page).not.toContain('<dt>Placed</dt>');
  });

  it('shows a customer the same Placed entry as staff on its own placed order', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const email = 'placed-customer@example.test';
    const customer = (await app.post('/api/customers', { ...CUSTOMER, email })).json;
    const accountId = await createAccount(
      app.db.pool,
      email,
      await hashPassword('customer-secret'),
      'customer',
      customer.id,
    );
    const token = await createSession(app.db.pool, accountId);
    const order = (await app.post('/api/orders', { customerId: customer.id, note: '' })).json;
    await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    await app.post(`/api/orders/${order.id}/place`);
    await setDates(order.id);

    const own = await send(app, 'GET', `/orders/${order.id}`, token);
    expect(own.status).toBe(200);
    expect(own.text).toMatch(PLACED);
    expect((await app.get(`/orders/${order.id}`)).text).toMatch(PLACED);
  });
});
```

The new file is not in `STAFF_FILES` of `vitest.config.ts`, so it runs with the helper's admin session only, which may cancel a placed order. Do not add it to that list.

### Step 2: run the tests and see them fail

Run: `bash scripts/test.sh`

Expected: the type check passes. In `test/order-page-placed.test.ts` the placed, shipped and customer tests fail because there is no `Placed` entry. The draft and both cancelled tests already pass: they guard the condition of step 3. The script stops at the failing `npm test`.

### Step 3: implement

In `src/orders/pages.ts`, in `orderPage`, directly after

```ts
        <dt>Created</dt>
        <dd>${day(order.createdAt)}</dd>
```

add

```ts
        ${(order.status === 'placed' || order.status === 'shipped') &&
        order.placedAt &&
        html`<dt>Placed</dt>
          <dd>${day(order.placedAt)}</dd>`}
```

`day` is the helper already used for `Created`. The entry is outside every `staff` condition, so both views show it.

### Step 4: verify

Run: `bash scripts/test.sh`
Expected: passes (type check, all tests, invoice service tests).

Run: `npm run build`
Expected: passes.

### Step 5: commit

```
git add test/order-page-placed.test.ts src/orders/pages.ts
git commit -m "Show on the order page when an order was placed (#179)"
```

## Acceptance criteria map

| AC | Test in `test/order-page-placed.test.ts` |
|----|------------------------------------------|
| 1 | shows Placed after Created on a placed order |
| 2 | shows Placed after Created on a shipped order |
| 3 | has no Placed entry on a draft |
| 4 | the two cancelled-order tests |
| 5 | shows a customer the same Placed entry as staff on its own placed order |
