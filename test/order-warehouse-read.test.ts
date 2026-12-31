import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createAccount, createSession } from '../src/accounts/store.js';
import { hashPassword } from '../src/accounts/passwords.js';
import { type TestApp, startApp } from './helpers/app.js';
import { refusedNotAllowed, send, setupWorld, stopWorld, UNKNOWN_ID, type World } from './helpers/access.js';
import { newOrder, newProduct, SHIPMENT, stockIn } from './helpers/orders.js';

/** Adds a warehouse through the API and answers its id. */
async function warehouse(app: TestApp, name: string, city: string): Promise<{ id: number; name: string; city: string; phone: string; hours: string }> {
  const response = await app.post('/api/warehouses', { name, city });
  expect(response.status).toBe(201);
  return response.json;
}

describe('the warehouse of an order over the API', () => {
  let app: TestApp | undefined;
  let world: World | undefined;
  afterEach(async () => {
    if (world) await stopWorld(world);
    world = undefined;
    await app?.stop();
    app = undefined;
  });

  it('answers the warehouse of a placed order to an admin account, with exactly five keys', async () => {
    app = await startApp();
    const east = await warehouse(app, 'East', 'Harwick');
    const product = await newProduct(app, { stock: 0 });
    await stockIn(app.db.pool, product.id, 'East', 10);
    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    const placed = (await app.post(`/api/orders/${order.id}/place`)).json;
    expect(placed.warehouseId).toBe(east.id);

    const answer = await app.get(`/api/orders/${order.id}/warehouse`);
    expect(answer.status).toBe(200);
    expect(Object.keys(answer.json).sort()).toEqual(['city', 'hours', 'id', 'name', 'phone']);
    expect(answer.json).toEqual({ id: east.id, name: 'East', city: 'Harwick', phone: east.phone, hours: east.hours });
  });

  it('answers 404 not_found with Warehouse not found for an order not placed yet', async () => {
    app = await startApp();
    const order = await newOrder(app);

    const answer = await app.get(`/api/orders/${order.id}/warehouse`);
    expect(answer.status).toBe(404);
    expect(answer.json.error.code).toBe('not_found');
    expect(answer.json.error.message).toBe('Warehouse not found');
  });

  it('answers an unknown order with the same error as GET /api/orders/:id', async () => {
    app = await startApp();

    const own = await app.get(`/api/orders/${UNKNOWN_ID}`);
    const warehouseAnswer = await app.get(`/api/orders/${UNKNOWN_ID}/warehouse`);
    expect(warehouseAnswer.status).toBe(404);
    expect(warehouseAnswer.json).toEqual(own.json);
  });

  it('answers a staff account the same warehouse for a placed order', async () => {
    app = await startApp();
    const east = await warehouse(app, 'East', 'Harwick');
    const product = await newProduct(app, { stock: 0 });
    await stockIn(app.db.pool, product.id, 'East', 10);
    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    await app.post(`/api/orders/${order.id}/place`);

    const accountId = await createAccount(app.db.pool, 'staff-read@example.com', await hashPassword('staff-secret'), 'staff', null);
    const token = await createSession(app.db.pool, accountId);
    const answer = await send(app, 'GET', `/api/orders/${order.id}/warehouse`, token);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ id: east.id, name: 'East', city: 'Harwick', phone: east.phone, hours: east.hours });
  });

  it('refuses a customer account with 403 not_allowed, also for its own order', async () => {
    world = await setupWorld();
    const { a, b } = world;

    const own = await send(world.app, 'GET', `/api/orders/${a.placed}/warehouse`, a.token);
    expect(refusedNotAllowed(own, 'GET')).toBe(true);
    expect(own.json.error.code).toBe('not_allowed');

    const other = await send(world.app, 'GET', `/api/orders/${b.placed}/warehouse`, a.token);
    expect(refusedNotAllowed(other, 'GET')).toBe(true);
  });
});

describe('the API document lists the warehouse call', () => {
  it('has an Orders row for the call that names its 404 and 403 answers', () => {
    const doc = readFileSync(new URL('../docs/api.md', import.meta.url), 'utf8');
    const row = doc.split('\n').find((line) => line.startsWith('| `GET /api/orders/:id/warehouse` |'));
    expect(row, 'the Orders row of the warehouse call').toBeDefined();
    expect(row).toContain('not_found');
    expect(row).toContain('not_allowed');
  });
});
