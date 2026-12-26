import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { newestOrderByCustomer } from '../src/orders/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newProduct } from './helpers/orders.js';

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

  it('keeps the order of the rows, the add form and the API answer', async () => {
    const page = (await app.get('/customers')).text;
    const listed = (await app.get('/api/customers')).json.customers as Record<string, unknown>[];
    const shown = [...page.matchAll(/href="\/customers\/(\d+)"/g)].map((match) => Number(match[1]));
    expect(shown).toEqual(listed.map((customer) => customer.id));
    expect(page).toContain('<form class="fields" method="post" action="/customers">');
    const keys = ['addressLine1', 'addressLine2', 'city', 'country', 'email', 'id', 'name', 'phone', 'postcode', 'priceListId'];
    for (const customer of listed) expect(Object.keys(customer).sort()).toEqual(keys);
  });
});
