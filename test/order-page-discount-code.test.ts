import { afterEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder } from './helpers/orders.js';

describe('order page: the discount code of the order', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  it('shows the discount code of an order that has one', async () => {
    app = await startApp();
    const customer = (await app.post('/api/customers', { name: 'Harbour Hardware', email: 'hh@example.com', addressLine1: '1 Street', addressLine2: '', city: 'Town', postcode: 'AB1', country: 'GB' })).json;
    const order = (await app.post('/api/orders', { customerId: customer.id, note: '', discountCode: 'FLYER-2026' })).json;

    const page = (await app.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(/<dt>Discount code<\/dt>\s*<dd>FLYER-2026<\/dd>/);
  });

  it('shows no discount code for an order that has none', async () => {
    app = await startApp();
    const order = await newOrder(app);

    const page = (await app.get(`/orders/${order.id}`)).text;
    expect(page).not.toContain('Discount code');
  });
});
