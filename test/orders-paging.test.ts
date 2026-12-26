import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { send } from './helpers/access.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newProduct } from './helpers/orders.js';

/** The order ids of the rows of the order list, in the order the page lists them. */
function rowIds(text: string): number[] {
  return [...text.matchAll(/<td><a href="\/orders\/(\d+)">#\d+<\/a><\/td>/g)].map((match) => Number(match[1]));
}

describe('order list paging', () => {
  let app: TestApp;
  // Created in this order. The quantities vary, so the total sort differs from the date sort.
  const created: { id: number; quantity: number }[] = [];
  /** The ids newest first, as the date sort lists them. */
  const byDate = () => [...created].reverse().map((order) => order.id);
  /** The ids by total, highest first; the stable sort keeps the newest first on ties. */
  const byTotal = () =>
    [...created]
      .reverse()
      .sort((a, b) => b.quantity - a.quantity)
      .map((order) => order.id);

  beforeAll(async () => {
    app = await startApp();
    const product = await newProduct(app, { priceCents: 1000, stock: 10_000 });
    const customer = (await app.post('/api/customers', { ...CUSTOMER, name: 'Paging' })).json;
    for (let index = 0; index < 120; index += 1) {
      const quantity = ((index * 37) % 11) + 1;
      const order = (await app.post('/api/orders', { customerId: customer.id, note: '' })).json;
      await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity });
      created.push({ id: order.id, quantity });
    }
  }, 120_000);
  afterAll(() => app.stop());

  it('shows 50 orders per page in the date order, the last page with 20', async () => {
    const date = byDate();
    const first = await app.get('/orders');
    expect(rowIds(first.text)).toEqual(date.slice(0, 50));
    expect(first.text).toContain('<a href="/orders?page=2">Next</a>');

    const second = await app.get('/orders?page=2');
    expect(rowIds(second.text)).toEqual(date.slice(50, 100));

    const third = await app.get('/orders?page=3');
    expect(rowIds(third.text)).toEqual(date.slice(100));
    expect(third.text).toContain('<a href="/orders?page=2">Previous</a>');
    expect(third.text).not.toContain('>Next</a>');
  });

  it('pages the total sort and keeps the sort in its page links', async () => {
    const response = await app.get('/orders?sort=total&page=2');
    expect(rowIds(response.text)).toEqual(byTotal().slice(50, 100));
    expect(response.text).toContain('<a href="/orders?sort=total">Previous</a>');
    expect(response.text).toContain('<a href="/orders?sort=total&amp;page=3">Next</a>');
  });

  it('keeps the status filter in the page links of a filtered list', async () => {
    // Every order created above is a draft, so the draft filter shows the whole list in the same pages.
    const response = await app.get('/orders?status=draft&page=2');
    expect(rowIds(response.text)).toEqual(byDate().slice(50, 100));
    expect(response.text).toContain('<a href="/orders?status=draft">Previous</a>');
    expect(response.text).toContain('<a href="/orders?status=draft&amp;page=3">Next</a>');
  });

  it('shows an empty table past the last page, with First page back to the start', async () => {
    const past = await app.get('/orders?page=4');
    expect(past.status).toBe(200);
    expect(rowIds(past.text)).toEqual([]);
    expect(past.text).toContain('<a href="/orders?page=3">Previous</a>');
    expect(past.text).toContain('<a href="/orders">First page</a>');

    const far = await app.get('/orders?page=99');
    expect(rowIds(far.text)).toEqual([]);
    expect(far.text).not.toContain('>Previous</a>');
    expect(far.text).toContain('<a href="/orders">First page</a>');
  });

  it('shows an empty table for a page value that is not valid', async () => {
    for (const path of ['/orders?page=0', '/orders?page=abc', '/orders?page=2.0', '/orders?page=2&page=3']) {
      const response = await app.get(path);
      expect(response.status).toBe(200);
      expect(rowIds(response.text)).toEqual([]);
      expect(response.text).toContain('<a href="/orders">First page</a>');
      expect(response.text).not.toContain('>Next</a>');
    }
  });

  it('keeps the page out of the header sort links', async () => {
    const text = (await app.get('/orders?page=2')).text;
    for (const key of ['customer', 'date', 'total']) {
      expect(text).toContain(`href="/orders?sort=${key}"`);
    }
  });

  it('lists all 120 orders in the API and in the CSV', async () => {
    const orders = (await app.get('/api/orders')).json.orders;
    expect(orders.map((order: { id: number }) => order.id)).toEqual(byDate());
    const csv = (await app.get('/api/orders.csv')).text;
    expect(csv.trim().split('\n')).toHaveLength(121);
    expect((await app.get('/api/orders.csv?page=2')).text).toBe(csv);
  });
});

describe('order list paging for a customer', () => {
  let app: TestApp;
  let token: string;
  const ofA: number[] = [];
  const ofB: number[] = [];

  beforeAll(async () => {
    app = await startApp();
    const product = await newProduct(app, { priceCents: 1000, stock: 10_000 });
    const customerA = (await app.post('/api/customers', { ...CUSTOMER, name: 'Paging A', email: 'paging-a@example.com' })).json;
    const customerB = (await app.post('/api/customers', { ...CUSTOMER, name: 'Paging B', email: 'paging-b@example.com' })).json;
    const accountId = await createAccount(
      app.db.pool,
      'paging-a@example.com',
      await hashPassword('customer-secret'),
      'customer',
      customerA.id,
    );
    token = await createSession(app.db.pool, accountId);

    const orderFor = async (customerId: number, into: number[]) => {
      const order = (await app.post('/api/orders', { customerId, note: '' })).json;
      await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
      into.push(order.id);
    };
    for (let index = 0; index < 60; index += 1) await orderFor(customerA.id, ofA);
    for (let index = 0; index < 5; index += 1) await orderFor(customerB.id, ofB);
  }, 120_000);
  afterAll(() => app.stop());

  it('shows only the own orders of the customer, paged, with no First page link on page 2', async () => {
    const response = await send(app, 'GET', '/orders?page=2', token);
    expect(response.status).toBe(200);
    const shown = rowIds(response.text);
    // Newest first: the customer's 60 orders, of which page 2 holds the last 10.
    const newestFirst = [...ofA].reverse();
    expect(shown).toEqual(newestFirst.slice(50));
    expect(shown.every((id) => ofA.includes(id))).toBe(true);
    expect(shown.some((id) => ofB.includes(id))).toBe(false);
    expect(response.text).not.toContain('>First page</a>');
    expect(response.text).toContain('<a href="/orders">Previous</a>');
  });
});
