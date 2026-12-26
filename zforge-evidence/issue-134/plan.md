# Plan: show the last order next to each customer (issue-134)

Spec: `zforge-evidence/issue-134/spec.md`. Tier: medium.

No schema migration, dependency, configuration or documentation change. `docs/api.md` is unchanged because no API answer changes.

Commands (the only project commands used): `bash scripts/test.sh` (type check, vitest, invoice service tests) and `npm run build`. The tests read the database variables from the environment; do not start services or hard-code values.

## Task 1: read the newest order of every customer in one query

Files: `test/customers-last-order.test.ts` (new), `src/orders/store.ts`.

1. Write the failing test:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newestOrderByCustomer } from '../src/orders/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

let customers = 0;

async function newCustomer(): Promise<number> {
  customers += 1;
  const email = `last-order-${customers}@example.com`;
  return (await app.post('/api/customers', { ...CUSTOMER, name: `Last Order ${customers}`, email })).json.id;
}

async function newOrderOf(customerId: number): Promise<number> {
  return (await app.post('/api/orders', { customerId })).json.id;
}

async function createdAt(orderId: number, time: string): Promise<void> {
  await app.db.pool.query('UPDATE orders SET created_at = $2 WHERE id = $1', [orderId, time]);
}

describe('newestOrderByCustomer', () => {
  it('gives each customer the order created last, not the one with the highest id', async () => {
    const first = await newCustomer();
    const second = await newCustomer();
    const newest = await newOrderOf(first);
    const older = await newOrderOf(first);
    const other = await newOrderOf(second);
    await createdAt(newest, '2026-05-02T10:00:00Z');
    await createdAt(older, '2026-05-01T10:00:00Z');
    await createdAt(other, '2026-06-01T10:00:00Z');
    const orders = await newestOrderByCustomer(app.db.pool);
    expect(orders.get(first)).toEqual({ id: newest, createdAt: new Date('2026-05-02T10:00:00Z') });
    expect(orders.get(second)?.id).toBe(other);
  });

  it('takes the higher id on equal creation times', async () => {
    const customer = await newCustomer();
    const lower = await newOrderOf(customer);
    const higher = await newOrderOf(customer);
    await createdAt(higher, '2026-05-01T10:00:00Z');
    await createdAt(lower, '2026-05-01T10:00:00Z');
    expect((await newestOrderByCustomer(app.db.pool)).get(customer)?.id).toBe(higher);
  });

  it('has no entry for a customer without orders', async () => {
    const customer = await newCustomer();
    expect((await newestOrderByCustomer(app.db.pool)).has(customer)).toBe(false);
  });
});
```

2. Run `bash scripts/test.sh`. Expected: fails in the type check, `newestOrderByCustomer` is not exported.
3. Implement in `src/orders/store.ts`, after `listOrdersOfCustomer`:

```ts
/** The newest order of every customer that has one, read in one query; on equal times the higher id. Every status. */
export async function newestOrderByCustomer(db: Queryable): Promise<Map<number, { id: number; createdAt: Date }>> {
  const result = await db.query(
    `SELECT DISTINCT ON (customer_id) customer_id AS "customerId", id, created_at AS "createdAt"
     FROM orders ORDER BY customer_id, created_at DESC, id DESC`,
  );
  return new Map(result.rows.map(({ customerId, id, createdAt }) => [customerId, { id, createdAt }]));
}
```

4. Run `bash scripts/test.sh`. Expected: passes.
5. Commit: `Read the newest order of every customer in one query (issue-134)`.

Criteria: 2 (which order), 3, 4.

## Task 2: show the `Last order` column on the customers page

Files: `test/customers-last-order.test.ts`, `test/customer-page.test.ts`, `src/customers/routes.ts`.

1. Write the failing tests. In `test/customer-page.test.ts`, change the header test to:

```ts
  it('shows the header cells Name, Short, Email, Address, Last order in that order', async () => {
    const response = await app.get('/customers');
    const headers = [...response.text.matchAll(/<th>([^<]*)<\/th>/g)].map((match) => match[1]);
    expect(headers).toEqual(['Name', 'Short', 'Email', 'Address', 'Last order']);
  });
```

In `test/customers-last-order.test.ts`, add `import { newProduct } from './helpers/orders.js';` and:

```ts
/** The Last order cell in the row of this customer (matched by its link, never by name). */
async function lastOrderCell(customerId: number): Promise<string> {
  const response = await app.get('/customers');
  const rows = response.text.match(/<tr>[\s\S]*?<\/tr>/g) ?? [];
  const row = rows.find((tr) => tr.includes(`href="/customers/${customerId}"`));
  const cell = row ? /<td class="last-order">([\s\S]*?)<\/td>/.exec(row) : null;
  if (!cell) throw new Error(`no Last order cell in the row of customer ${customerId}`);
  return cell[1]!.trim();
}

const link = (orderId: number, date: string) => `<a href="/orders/${orderId}">${date}</a>`;

describe('customers page, Last order', () => {
  it('shows the UTC day of the newest order, linked to that order', async () => {
    const customer = await newCustomer();
    const newest = await newOrderOf(customer);
    const older = await newOrderOf(customer);
    await createdAt(newest, '2026-03-31T23:30:00Z');
    await createdAt(older, '2026-03-01T10:00:00Z');
    expect(await lastOrderCell(customer)).toBe(link(newest, '2026-03-31'));
  });

  it('shows none, without a link, for a customer without orders', async () => {
    const customer = await newCustomer();
    expect(await lastOrderCell(customer)).toBe('none');
  });

  it('never shows the order of another customer', async () => {
    const first = await newCustomer();
    const second = await newCustomer();
    const quiet = await newCustomer();
    const firstOrder = await newOrderOf(first);
    const secondOrder = await newOrderOf(second);
    await createdAt(firstOrder, '2026-04-01T10:00:00Z');
    await createdAt(secondOrder, '2026-04-02T10:00:00Z');
    expect(await lastOrderCell(first)).toBe(link(firstOrder, '2026-04-01'));
    expect(await lastOrderCell(second)).toBe(link(secondOrder, '2026-04-02'));
    expect(await lastOrderCell(quiet)).toBe('none');
  });

  it.each(['draft', 'cancelled'])('counts a %s order when it is the newest', async (status) => {
    const customer = await newCustomer();
    const product = await newProduct(app);
    const placed = await newOrderOf(customer);
    await app.post(`/api/orders/${placed}/lines`, { productId: product.id, quantity: 1 });
    expect((await app.post(`/api/orders/${placed}/place`)).json.status).toBe('placed');
    const newest = await newOrderOf(customer);
    if (status === 'cancelled') {
      expect((await app.post(`/api/orders/${newest}/cancel`)).json.status).toBe('cancelled');
    }
    expect(await lastOrderCell(customer)).toContain(`href="/orders/${newest}"`);
  });
});
```

Also add `vi` to the `vitest` import and append this block. Keep it last in the file: it starts its own application, so the first measurement really has one customer, and it reassigns `app`, which the helpers use. The top-level `afterAll` reads `app` when it runs, so it stops the second application.

```ts
describe('customers page, queries and unchanged parts', () => {
  beforeAll(async () => {
    const earlier = app;
    app = await startApp();
    await earlier.stop();
  });

  /** The SQL of every query made through the pool while the page loads. */
  async function queriesOfPage(): Promise<string[]> {
    const spy = vi.spyOn(app.db.pool, 'query');
    try {
      expect((await app.get('/customers')).status).toBe(200);
      return spy.mock.calls.map((call) => String(call[0]));
    } finally {
      spy.mockRestore();
    }
  }

  it('reads the last orders with one query, however many customers there are', async () => {
    await newOrderOf(await newCustomer());
    const withOne = await queriesOfPage();
    for (let index = 0; index < 3; index += 1) await newOrderOf(await newCustomer());
    const withSeveral = await queriesOfPage();
    expect(withSeveral).toHaveLength(withOne.length);
    expect(withSeveral.filter((sql) => /\bFROM orders\b/.test(sql))).toHaveLength(1);
  });
});
```

2. Run `bash scripts/test.sh`. Expected: the header test, the new page tests and the query test fail (no `Last order` column, and no query on `orders`).
3. Implement in `src/customers/routes.ts`:
   - Import: `import { listOrdersOfCustomer, newestOrderByCustomer, type OrderSummary } from '../orders/store.js';`
   - Signature: `function customersPage(customers: Customer[], lastOrders: Awaited<ReturnType<typeof newestOrderByCustomer>>): Html`
   - Add `<th>Last order</th>` after `<th>Address</th>`.
   - Change the row callback to a block body and add the cell after the address cell:

```ts
${customers.map((customer) => {
  const last = lastOrders.get(customer.id);
  return html`<tr>
    <td class="name"><a href="/customers/${customer.id}">${customer.name}</a></td>
    <td class="short">${shortCode(customer.name)}</td>
    <td>${customer.email}</td>
    <td class="name">${addressOf(customer)}</td>
    <td class="last-order">${last ? html`<a href="/orders/${last.id}">${day(last.createdAt)}</a>` : 'none'}</td>
  </tr>`;
})}
```

   - Route `GET /customers`:

```ts
    handle: async ({ pool }) => {
      const [customers, lastOrders] = await Promise.all([listCustomers(pool), newestOrderByCustomer(pool)]);
      return { page: customersPage(customers, lastOrders) };
    },
```

4. Run `bash scripts/test.sh`. Expected: passes.
5. Commit: `Show the last order next to each customer (issue-134)`.

Criteria: 1, 2, 3, 4, 5, 6.

## Task 3: guard what must stay unchanged

Files: `test/customers-last-order.test.ts`.

These are regression tests for behaviour the change must not alter, so they pass when written.

1. Inside the last block (`customers page, queries and unchanged parts`), after the query test, add:

```ts
  it('keeps the order of the rows, the add form and the API answer', async () => {
    const page = (await app.get('/customers')).text;
    const listed = (await app.get('/api/customers')).json.customers as Record<string, unknown>[];
    const shown = [...page.matchAll(/href="\/customers\/(\d+)"/g)].map((match) => Number(match[1]));
    expect(shown).toEqual(listed.map((customer) => customer.id));
    expect(page).toContain('<form class="fields" method="post" action="/customers">');
    const keys = ['addressLine1', 'addressLine2', 'city', 'country', 'email', 'id', 'name', 'postcode', 'priceListId'];
    for (const customer of listed) expect(Object.keys(customer).sort()).toEqual(keys);
  });
```

2. Run `bash scripts/test.sh`. Expected: passes, including the unchanged `test/access-customer.test.ts`, whose "every read route that is not in the customer list" test answers 403 to a customer account on `/customers`.
3. Run `npm run build`. Expected: passes.
4. Commit: `Test the unchanged parts of the customers page (issue-134)`.

Criteria: 7, 8.

## Criteria coverage

| Criterion | Task |
| --- | --- |
| 1 column `Last order` | 2 |
| 2 newest order, UTC date, link, tie by id | 1, 2 |
| 3 `none` without link | 1, 2 |
| 4 no order of another customer | 1, 2 |
| 5 draft and cancelled count | 2 |
| 6 one query | 1, 2 |
| 7 existing columns, row order, form, API | 2, 3 |
| 8 customer account refused | 3 (existing access test; no access code changes) |
