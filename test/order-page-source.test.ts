import { afterEach, describe, expect, it } from 'vitest';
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
