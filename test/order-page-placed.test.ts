import { afterEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

const CREATED = /<dt>Created<\/dt>\s*<dd>2026-01-02<\/dd>/;
const PLACED = /<dt>Created<\/dt>\s*<dd>2026-01-02<\/dd>\s*<dt>Placed<\/dt>\s*<dd>2026-03-04<\/dd>/;
const statusIs = (status: string) => new RegExp(`<dt>Status</dt>\\s*<dd>${status}</dd>`);

describe('order page: the date the order was placed', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** Both times late in the UTC day, and on different days, so that a wrong date shows. */
  async function setDates(id: number) {
    await app!.db.pool.query('UPDATE orders SET created_at = $2 WHERE id = $1', [id, '2026-01-02T23:30:00Z']);
    await app!.db.pool.query('UPDATE orders SET placed_at = $2 WHERE id = $1 AND placed_at IS NOT NULL', [
      id,
      '2026-03-04T23:30:00Z',
    ]);
  }

  async function placed() {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id);
    await setDates(order.id);
    return order;
  }

  it('shows Placed after Created on a placed order', async () => {
    const order = await placed();

    const page = (await app!.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(statusIs('placed'));
    expect(page).toMatch(PLACED);
  });

  it('shows Placed after Created on a shipped order', async () => {
    const order = await placed();
    await app!.post(`/api/orders/${order.id}/ship`, SHIPMENT);

    const page = (await app!.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(statusIs('shipped'));
    expect(page).toMatch(PLACED);
  });

  it('has no Placed entry on a draft', async () => {
    app = await startApp();
    const draft = await newOrder(app);
    await setDates(draft.id);

    const page = (await app.get(`/orders/${draft.id}`)).text;
    expect(page).toMatch(statusIs('draft'));
    expect(page).toMatch(CREATED);
    expect(page).not.toContain('<dt>Placed</dt>');
  });

  it('has no Placed entry on an order cancelled as a draft', async () => {
    app = await startApp();
    const draft = await newOrder(app);
    await app.post(`/api/orders/${draft.id}/cancel`);
    await setDates(draft.id);

    const page = (await app.get(`/orders/${draft.id}`)).text;
    expect(page).toMatch(statusIs('cancelled'));
    expect(page).toMatch(CREATED);
    expect(page).not.toContain('<dt>Placed</dt>');
  });

  it('has no Placed entry on an order cancelled after it was placed', async () => {
    const order = await placed();
    await app!.post(`/api/orders/${order.id}/cancel`);

    const row = await app!.db.pool.query('SELECT placed_at FROM orders WHERE id = $1', [order.id]);
    expect(row.rows[0].placed_at).not.toBeNull();
    const page = (await app!.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(statusIs('cancelled'));
    expect(page).toMatch(CREATED);
    expect(page).not.toContain('<dt>Placed</dt>');
  });

  it('shows a customer the same Placed entry as staff on its own placed order', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const email = 'placed-customer@example.test';
    const customer = (await app.post('/api/customers', { ...CUSTOMER, email })).json;
    const accountId = await createAccount(
      app.db.pool,
      email,
      await hashPassword('customer-secret'),
      'customer',
      customer.id,
    );
    const token = await createSession(app.db.pool, accountId);
    const order = (await app.post('/api/orders', { customerId: customer.id, note: '' })).json;
    await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    await app.post(`/api/orders/${order.id}/place`);
    await setDates(order.id);

    const own = await send(app, 'GET', `/orders/${order.id}`, token);
    expect(own.status).toBe(200);
    expect(own.text).toMatch(PLACED);
    expect((await app.get(`/orders/${order.id}`)).text).toMatch(PLACED);
  });
});
