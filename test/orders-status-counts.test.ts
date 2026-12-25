import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { countByStatus, STATUSES, type Status } from '../src/orders/status.js';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newOrder, newProduct, placedOrder, SHIPMENT, stockIn } from './helpers/orders.js';

function withStatuses(statuses: Status[]): { status: Status }[] {
  return statuses.map((status) => ({ status }));
}

describe('countByStatus', () => {
  it('counts the orders of each status', () => {
    const counts = countByStatus(withStatuses(['draft', 'draft', 'placed', 'cancelled']));
    expect(counts).toEqual({ draft: 2, placed: 1, shipped: 0, cancelled: 1 });
  });

  it('gives all four statuses zero for an empty list', () => {
    expect(countByStatus([])).toEqual({ draft: 0, placed: 0, shipped: 0, cancelled: 0 });
  });

  it('has exactly the keys of STATUSES, and its values sum to the number of orders', () => {
    const orders = withStatuses(['shipped', 'shipped', 'shipped', 'draft']);
    const counts = countByStatus(orders);
    expect(Object.keys(counts).sort()).toEqual([...STATUSES].sort());
    expect(Object.values(counts).reduce((sum, count) => sum + count, 0)).toBe(orders.length);
  });
});

/** The line between the link paragraph and the table, or undefined when it is not there. */
const LINE = /<\/p>\s*<p>([^<]*)<\/p>\s*<div class="table">/;
const lineOf = (html: string): string | undefined => LINE.exec(html)?.[1];

/** The line the page must show, computed from the orders the API lists to the same viewer. */
async function expectedLine(app: TestApp): Promise<string> {
  const { orders } = (await app.get('/api/orders')).json as { orders: { status: Status }[] };
  const counts = countByStatus(orders);
  return STATUSES.map((status) => `${counts[status]} ${status}`).join(', ');
}

describe('the order list line of counts', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
    const product = await newProduct(app);
    await newOrder(app);
    await newOrder(app);
    await placedOrder(app, product.id);
    const cancelled = await newOrder(app);
    await app.post(`/api/orders/${cancelled.id}/cancel`);
  });
  afterAll(() => app.stop());

  it('is a line directly above the table, after the link paragraph (AC1)', async () => {
    const response = await app.get('/orders');
    expect(response.status).toBe(200);
    expect(lineOf(response.text)).toBe(await expectedLine(app));
    expect(lineOf(response.text)).toMatch(/^\d+ draft, \d+ placed, \d+ shipped, \d+ cancelled$/);
  });

  it('shows the same line for every sort (AC3)', async () => {
    const expected = await expectedLine(app);
    for (const sort of ['customer', 'date', 'total']) {
      const response = await app.get(`/orders?sort=${sort}`);
      expect(lineOf(response.text)).toBe(expected);
    }
  });

  it('counts all orders also with a search and a filter', async () => {
    const expected = await expectedLine(app);
    for (const query of ['customer=nobody-has-this', 'status=placed&customer=nobody-has-this']) {
      expect(lineOf((await app.get(`/orders?${query}`)).text)).toBe(expected);
    }
  });
});

describe('the order list line with a status that has no orders', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
    await newOrder(app);
  });
  afterAll(() => app.stop());

  it('shows 0 for a status with no orders (AC4)', async () => {
    const response = await app.get('/orders');
    expect(lineOf(response.text)).toBe('1 draft, 0 placed, 0 shipped, 0 cancelled');
  });
});

describe('the order list line with no orders at all', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
  });
  afterAll(() => app.stop());

  it('shows zero for every status (AC4)', async () => {
    const response = await app.get('/orders');
    expect(response.status).toBe(200);
    expect(lineOf(response.text)).toBe('0 draft, 0 placed, 0 shipped, 0 cancelled');
  });
});

/** Creates an order of a customer and moves it to the status. */
async function orderIn(app: TestApp, customerId: number, status: Status, productId: number): Promise<number> {
  const order = (await app.post('/api/orders', { customerId, note: '' })).json;
  if (status === 'cancelled') {
    await app.post(`/api/orders/${order.id}/cancel`);
    return order.id;
  }
  if (status === 'draft') return order.id;
  await app.post(`/api/orders/${order.id}/lines`, { productId, quantity: 1 });
  await app.post(`/api/orders/${order.id}/place`);
  if (status === 'shipped') await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
  return order.id;
}

/** The order list as a customer who signed in with this session token sees it. */
async function listAs(app: TestApp, token: string): Promise<string> {
  const response = await fetch(`${app.base}/orders`, { headers: { cookie: `session=${token}` }, redirect: 'manual' });
  expect(response.status).toBe(200);
  return response.text();
}

describe('the order list line is scoped to the viewer', () => {
  let app: TestApp;
  let productId: number;
  let first: { id: number };
  let second: { id: number };
  let firstToken: string;
  let secondToken: string;

  beforeAll(async () => {
    app = await startApp();
    productId = (await newProduct(app)).id;
    await stockIn(app.db.pool, productId, 'Main', 100);
    first = (await app.post('/api/customers', { ...CUSTOMER, name: 'Scope First Ltd', email: 'scope.first@example.com' })).json;
    second = (await app.post('/api/customers', { ...CUSTOMER, name: 'Scope Second Ltd', email: 'scope.second@example.com' })).json;

    // First: 2 draft, 1 placed, 1 shipped. Second: 2 placed, 1 cancelled.
    for (const status of ['draft', 'draft', 'placed', 'shipped'] as Status[]) await orderIn(app, first.id, status, productId);
    for (const status of ['placed', 'placed', 'cancelled'] as Status[]) await orderIn(app, second.id, status, productId);

    const firstAccount = await createAccount(app.db.pool, 'scope.first@example.com', await hashPassword('customer-secret'), 'customer', first.id);
    const secondAccount = await createAccount(app.db.pool, 'scope.second@example.com', await hashPassword('customer-secret'), 'customer', second.id);
    firstToken = await createSession(app.db.pool, firstAccount);
    secondToken = await createSession(app.db.pool, secondAccount);
  });
  afterAll(() => app.stop());

  it('counts all orders for staff, and the four numbers sum to the orders listed (AC2, AC5)', async () => {
    const response = await app.get('/orders');
    expect(lineOf(response.text)).toBe('2 draft, 3 placed, 1 shipped, 1 cancelled');
    const { orders } = (await app.get('/api/orders')).json as { orders: unknown[] };
    expect(orders).toHaveLength(7);
    expect(lineOf(response.text)).toBe(await expectedLine(app));
  });

  it('counts only the orders of the customer, for the first customer (AC2, AC5, AC6)', async () => {
    const html = await listAs(app, firstToken);
    expect(lineOf(html)).toBe('2 draft, 1 placed, 1 shipped, 0 cancelled');
    const rows = html.match(/href="\/orders\/\d+"/g) ?? [];
    expect(rows).toHaveLength(4);
  });

  it('counts only the orders of the customer, for the second customer (AC2, AC5, AC6)', async () => {
    const html = await listAs(app, secondToken);
    expect(lineOf(html)).toBe('0 draft, 2 placed, 0 shipped, 1 cancelled');
    const rows = html.match(/href="\/orders\/\d+"/g) ?? [];
    expect(rows).toHaveLength(3);
  });
});
