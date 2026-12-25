import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { countByStatus, STATUSES, type Status } from '../src/orders/status.js';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, placedOrder } from './helpers/orders.js';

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

  it('is a line directly after the link paragraph and directly before the table (AC1)', async () => {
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
