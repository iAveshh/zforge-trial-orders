import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { send, setupWorld, stopWorld, UNKNOWN_ID, type World } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

describe('order page: the source of the order', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  it('offers phone, email and web in the new-order form, with phone selected', async () => {
    app = await startApp();
    await app.post('/api/customers', CUSTOMER);
    const page = (await app.get('/orders/new')).text;
    const select = page.match(/<select name="source">[\s\S]*?<\/select>/)?.[0] ?? '';
    expect(select).toContain('<option value="phone" selected>phone</option>');
    expect(select).toContain('<option value="email">email</option>');
    expect(select).toContain('<option value="web">web</option>');
  });

  it('creates an order with the source that the form names', async () => {
    app = await startApp();
    const customer = (await app.post('/api/customers', CUSTOMER)).json;
    const created = await app.form('/orders', { customerId: String(customer.id), note: '', source: 'email' });
    expect(created.status).toBe(303);
    const id = Number(created.location.split('/').pop());
    const listed = (await app.get('/api/orders')).json.orders.find((row: { id: number }) => row.id === id);
    expect(listed.source).toBe('email');
  });

  it('answers the error page and creates no order for a form source that is not offered', async () => {
    app = await startApp();
    const customer = (await app.post('/api/customers', CUSTOMER)).json;
    const before = (await app.get('/api/orders')).json.orders.length;
    const response = await app.form('/orders', { customerId: String(customer.id), note: '', source: 'fax' });
    expect(response.status).toBe(400);
    expect(response.text).toContain('Source must be one of phone, email, web');
    expect((await app.get('/api/orders')).json.orders.length).toBe(before);
  });
});

describe('order page: the source shown to staff and to the customer', () => {
  let world: World;
  beforeAll(async () => {
    world = await setupWorld();
  });
  afterAll(async () => {
    await stopWorld(world);
  });

  it('shows the source to staff and to the customer of the order, and refuses another customer as before', async () => {
    const { app, a, b } = world;
    await app.db.pool.query(`UPDATE orders SET source = 'web' WHERE id = $1`, [a.placed]);

    const staff = await app.get(`/orders/${a.placed}`);
    expect(staff.text).toMatch(/<dt>Source<\/dt>\s*<dd>web<\/dd>/);

    const own = await send(app, 'GET', `/orders/${a.placed}`, a.token);
    expect(own.status).toBe(200);
    expect(own.text).toMatch(/<dt>Source<\/dt>\s*<dd>web<\/dd>/);

    const foreign = await send(app, 'GET', `/orders/${a.placed}`, b.token);
    const unknown = await send(app, 'GET', `/orders/${UNKNOWN_ID}`, b.token);
    expect(foreign.status).toBe(404);
    expect(foreign.text).toBe(unknown.text);
  });
});
