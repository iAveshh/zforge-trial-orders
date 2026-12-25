import { createAccount, createSession } from '../src/accounts/store.js';
import { hashPassword } from '../src/accounts/passwords.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { send } from './helpers/access.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newProduct, placedOrder } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
  // One placed order, so the list is not empty.
  const product = await newProduct(app);
  await placedOrder(app, product.id);
});
afterAll(() => app.stop());

const allStatusLinks = [
  '<a href="/orders?status=draft">Draft</a>',
  '<a href="/orders?status=placed">Placed</a>',
  '<a href="/orders?status=shipped">Shipped</a>',
  '<a href="/orders?status=cancelled">Cancelled</a>',
];

describe('the status links of the order list', () => {
  it('with no filter: All is plain text and each status is a link', async () => {
    const response = await app.get('/orders');
    expect(response.status).toBe(200);
    expect(response.text).not.toContain('<a href="/orders">All</a>');
    for (const link of allStatusLinks) expect(response.text).toContain(link);
  });

  it('with a filter: All is a link, the active status is plain text, the others are links', async () => {
    const response = await app.get('/orders?status=placed');
    expect(response.status).toBe(200);
    expect(response.text).toContain('<a href="/orders">All</a>');
    expect(response.text).not.toContain('href="/orders?status=placed"');
    expect(response.text).toContain('<a href="/orders?status=draft">Draft</a>');
    expect(response.text).toContain('<a href="/orders?status=shipped">Shipped</a>');
    expect(response.text).toContain('<a href="/orders?status=cancelled">Cancelled</a>');
  });
});

describe('the sort links of the order list keep the filter', () => {
  it('with no filter, the sort links are unchanged', async () => {
    const response = await app.get('/orders');
    expect(response.text).toContain('href="/orders?sort=customer"');
    expect(response.text).toContain('href="/orders?sort=date"');
    expect(response.text).toContain('href="/orders?sort=total"');
  });

  it('with a filter, each sort link keeps the status (escaped as the page sends it)', async () => {
    const response = await app.get('/orders?status=placed&sort=total');
    expect(response.text).toContain('href="/orders?sort=customer&amp;status=placed"');
    expect(response.text).toContain('href="/orders?sort=date&amp;status=placed"');
    expect(response.text).toContain('href="/orders?sort=total&amp;status=placed"');
  });
});

describe('the status links for a customer account', () => {
  it('show the status links, and no New order link', async () => {
    const customer = (await app.post('/api/customers', { ...CUSTOMER, name: 'Status Page Ltd', email: 'status-page@example.com' })).json;
    const accountId = await createAccount(app.db.pool, 'status-page-customer@example.com', await hashPassword('customer-secret'), 'customer', customer.id);
    const token = await createSession(app.db.pool, accountId);
    const response = await send(app, 'GET', '/orders', token);
    expect(response.status).toBe(200);
    for (const link of allStatusLinks) expect(response.text).toContain(link);
    expect(response.text).not.toContain('New order');
  });
});
