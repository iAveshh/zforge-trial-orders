import { afterEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send } from './helpers/access.js';
import { adminSession, startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newProduct, SHIPMENT, stockIn } from './helpers/orders.js';

describe('warehouses API: the number of shipped orders of one warehouse', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** A request made with the session of an account of its own, not the helper's. */
  async function getWith(base: string, path: string, token: string) {
    const response = await fetch(base + path, { headers: { cookie: `session=${token}` } });
    return { status: response.status, json: await response.json() };
  }

  /** Warehouse East holds the stock, so every order placed below comes from East. */
  async function setup(test: TestApp) {
    const east = (await test.post('/api/warehouses', { name: 'East', city: 'Harwick' })).json;
    const product = await newProduct(test, { stock: 0 });
    await stockIn(test.db.pool, product.id, 'East', 100);
    const customer = (await test.post('/api/customers', CUSTOMER)).json;

    const newOrder = async () => (await test.post('/api/orders', { customerId: customer.id, note: '' })).json;
    const placed = async () => {
      const order = await newOrder();
      await test.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
      return (await test.post(`/api/orders/${order.id}/place`)).json;
    };

    for (let i = 0; i < 2; i += 1) {
      const order = await placed();
      expect((await test.post(`/api/orders/${order.id}/ship`, SHIPMENT)).status).toBe(200);
    }
    await placed();
    const cancelled = await placed();
    const cancel = await send(test, 'POST', `/api/orders/${cancelled.id}/cancel`, await adminSession(test));
    expect(cancel.status).toBe(200);
    await newOrder();
    return { east, customerId: customer.id };
  }

  it('counts only the shipped orders of the warehouse, not drafts, placed or cancelled ones', async () => {
    app = await startApp();
    const { east } = await setup(app);
    const answer = await app.get(`/api/warehouses/${east.id}/order-count`);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ count: 2 });
  });

  it('answers 0 for a warehouse without orders', async () => {
    app = await startApp();
    const west = (await app.post('/api/warehouses', { name: 'West', city: 'Harwick' })).json;
    const answer = await app.get(`/api/warehouses/${west.id}/order-count`);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ count: 0 });
  });

  it('answers 404 not_found for an unknown id', async () => {
    app = await startApp();
    const answer = await app.get('/api/warehouses/999999/order-count');
    expect(answer.status).toBe(404);
    expect(answer.json.error.code).toBe('not_found');
  });

  it('answers a staff account with the count', async () => {
    app = await startApp();
    const { east } = await setup(app);
    const hash = await hashPassword('helper-secret');
    const staffId = await createAccount(app.db.pool, 'staff-count@helper.example.com', hash, 'staff', null);
    const token = await createSession(app.db.pool, staffId);
    const answer = await getWith(app.base, `/api/warehouses/${east.id}/order-count`, token);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ count: 2 });
  });

  it('refuses a customer account with 403 not_allowed', async () => {
    app = await startApp();
    const { east, customerId } = await setup(app);
    const hash = await hashPassword('customer-secret');
    const accountId = await createAccount(app.db.pool, 'count-customer@example.com', hash, 'customer', customerId);
    const token = await createSession(app.db.pool, accountId);
    const answer = await getWith(app.base, `/api/warehouses/${east.id}/order-count`, token);
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('not_allowed');
  });

  it('answers a signed-out request with 401', async () => {
    app = await startApp({ session: false });
    const answer = await app.get('/api/warehouses/1/order-count');
    expect(answer.status).toBe(401);
  });
});
