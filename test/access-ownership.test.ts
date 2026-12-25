import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { send, setupWorld, stopWorld, UNKNOWN_ID, type World } from './helpers/access.js';

describe('a customer sees only its own orders, invoices and returns (criteria 4, 5 and 9)', () => {
  let world: World;

  beforeAll(async () => {
    world = await setupWorld();
  });

  afterAll(async () => {
    await stopWorld(world);
  });

  it('lists only its own orders in the API, and its own orders only in the CSV (criterion 4)', async () => {
    const { app, a, b } = world;
    const api = await send(app, 'GET', '/api/orders', a.token);
    expect(api.status).toBe(200);
    const ids = api.json.orders.map((order: { id: number }) => order.id);
    expect(ids).toEqual(expect.arrayContaining([a.draft, a.placed, a.invoiced, a.shipped]));
    for (const foreign of [b.draft, b.placed, b.invoiced, b.shipped]) expect(ids).not.toContain(foreign);

    const csv = await send(app, 'GET', '/api/orders.csv', a.token);
    expect(csv.status).toBe(200);
    const rows = csv.text.trim().split('\r\n').slice(1);
    const csvIds = rows.map((row) => row.split(',')[0]);
    expect(csvIds).toEqual(expect.arrayContaining([String(a.draft), String(a.shipped)]));
    for (const foreign of [b.draft, b.placed, b.invoiced, b.shipped]) expect(csvIds).not.toContain(String(foreign));
  });

  it('shows its own order, and answers another customer’s order exactly as an unknown one (criterion 5)', async () => {
    const { app, a, b } = world;
    expect((await send(app, 'GET', `/orders/${a.shipped}`, a.token)).status).toBe(200);
    const foreign = await send(app, 'GET', `/orders/${b.shipped}`, a.token);
    const unknown = await send(app, 'GET', `/orders/${UNKNOWN_ID}`, a.token);
    expect(foreign.status).toBe(404);
    expect(foreign.text).toContain('data-code="not_found"');
    expect(foreign.text).toContain('Order not found');
    expect(foreign.text).toBe(unknown.text);
    expect(foreign.status).toBe(unknown.status);
  });

  it('answers the returns of its own order, and another customer’s order as an unknown one (JSON, whole)', async () => {
    const { app, a, b } = world;
    const own = await send(app, 'GET', `/api/orders/${a.shipped}/returns`, a.token);
    expect(own.status).toBe(200);
    expect(own.json.returns).toHaveLength(1);
    const foreign = await send(app, 'GET', `/api/orders/${b.shipped}/returns`, a.token);
    const unknown = await send(app, 'GET', `/api/orders/${UNKNOWN_ID}/returns`, a.token);
    expect(foreign.status).toBe(404);
    expect(foreign.json).toEqual({ error: { code: 'not_found', message: 'Order not found' } });
    expect(foreign.text).toBe(unknown.text);
  });

  it('shows its own invoice and answers another customer’s invoice as an unknown one, on the page and the print', async () => {
    const { app, a, b, stub } = world;
    expect((await send(app, 'GET', `/invoices/${a.invoice}`, a.token)).status).toBe(200);
    expect((await send(app, 'GET', `/invoices/${a.invoice}/print`, a.token)).status).toBe(200);

    const foreignPage = await send(app, 'GET', `/invoices/${b.invoice}`, a.token);
    const unknownPage = await send(app, 'GET', `/invoices/${UNKNOWN_ID}`, a.token);
    expect(foreignPage.status).toBe(404);
    expect(foreignPage.text).toContain('Invoice not found');
    expect(foreignPage.text).toContain('data-code="not_found"');
    expect(foreignPage.text).toBe(unknownPage.text);

    // The invoice service is not asked about a foreign invoice.
    const asked = stub.requests.length;
    const foreignPrint = await send(app, 'GET', `/invoices/${b.invoice}/print`, a.token);
    const unknownPrint = await send(app, 'GET', `/invoices/${UNKNOWN_ID}/print`, a.token);
    expect(foreignPrint.status).toBe(404);
    expect(foreignPrint.text).toBe(unknownPrint.text);
    expect(stub.requests.length).toBe(asked);
  });

  it('shows its own return print and answers another customer’s return as an unknown one', async () => {
    const { app, a, b, stub } = world;
    expect((await send(app, 'GET', `/returns/${a.ret}/print`, a.token)).status).toBe(200);
    const foreign = await send(app, 'GET', `/returns/${b.ret}/print`, a.token);
    const unknown = await send(app, 'GET', `/returns/${UNKNOWN_ID}/print`, a.token);
    expect(foreign.status).toBe(404);
    expect(foreign.text).toContain('Return not found');
    expect(foreign.text).toContain('data-code="not_found"');
    expect(foreign.text).toBe(unknown.text);

    const asked = stub.requests.length;
    await send(app, 'GET', `/returns/${b.ret}/print`, a.token);
    expect(stub.requests.length).toBe(asked);
  });

  it('answers its own account as 200 with email, role customer and its customer id (criterion 9)', async () => {
    const { app, a } = world;
    const me = await send(app, 'GET', '/api/me', a.token);
    expect(me.status).toBe(200);
    expect(me.json).toEqual({ email: a.email, role: 'customer', customerId: a.customerId });
  });

  it('lets an admin see every order of both customers, with no ownership check', async () => {
    const { app, a, b } = world;
    const ids = (await app.get('/api/orders')).json.orders.map((order: { id: number }) => order.id);
    expect(ids).toEqual(expect.arrayContaining([a.shipped, b.shipped]));
    expect((await app.get(`/orders/${b.shipped}`)).status).toBe(200);
    expect((await app.get(`/invoices/${b.invoice}`)).status).toBe(200);
  });
});
