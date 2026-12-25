import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

/** A customer with its own city and one order. */
async function customerWithOrder(name: string, city: string, email: string) {
  const customer = (await app.post('/api/customers', { ...CUSTOMER, name, email, city })).json;
  const order = (await app.post('/api/orders', { customerId: customer.id, note: '' })).json;
  return { customer, order };
}

/** The table row of one order on the list page, from its `<tr>` to its `</tr>`. */
function rowOf(text: string, orderId: number): string {
  const link = text.indexOf(`<a href="/orders/${orderId}">`);
  expect(link, `row of order ${orderId}`).toBeGreaterThan(-1);
  return text.slice(text.lastIndexOf('<tr>', link), text.indexOf('</tr>', link));
}

describe('order list city column', () => {
  const bergen = "Bergen <Nord> & Co";
  let bergenCustomer: number;
  let bergenOrder: number;
  let oslo: number;

  beforeAll(async () => {
    const bergenData = await customerWithOrder('Bergen Buyer', bergen, 'bergen@example.com');
    bergenCustomer = bergenData.customer.id;
    bergenOrder = bergenData.order.id;
    oslo = (await customerWithOrder('Oslo Buyer', 'Oslo', 'oslo@example.com')).order.id;
  });

  it('shows a City header after the Customer header for the admin', async () => {
    const page = (await app.get('/orders')).text;
    expect(page).toContain('<th>City</th>');
    const customerHeader = page.indexOf('<a href="/orders?sort=customer">Customer</a></th>');
    const cityHeader = page.indexOf('<th>City</th>');
    const statusHeader = page.indexOf('<th>Status</th>');
    expect(customerHeader).toBeGreaterThan(-1);
    expect(cityHeader).toBeGreaterThan(customerHeader);
    expect(statusHeader).toBeGreaterThan(cityHeader);
  });

  it('shows each order row with the city of its customer, escaped', async () => {
    const page = (await app.get('/orders')).text;
    expect(rowOf(page, bergenOrder)).toContain('<td>Bergen &lt;Nord&gt; &amp; Co</td>');
    expect(rowOf(page, oslo)).toContain('<td>Oslo</td>');
    expect(rowOf(page, oslo)).not.toContain('Bergen');
    expect(page).not.toContain('<Nord>');
  });

  it('shows the City header and only the own city to a customer', async () => {
    const account = await createAccount(
      app.db.pool,
      'bergen-login@example.com',
      await hashPassword('customer-secret'),
      'customer',
      bergenCustomer,
    );
    const token = await createSession(app.db.pool, account);
    const response = await fetch(`${app.base}/orders`, { headers: { cookie: `session=${token}` } });
    const page = await response.text();
    expect(response.status).toBe(200);
    expect(page).toContain('<th>City</th>');
    expect(rowOf(page, bergenOrder)).toContain('<td>Bergen &lt;Nord&gt; &amp; Co</td>');
    expect(page).not.toContain('<a href="/orders/' + oslo + '">');
    expect(page).not.toContain('Oslo');
  });

  it('shows the City header to a staff account', async () => {
    const account = await createAccount(
      app.db.pool,
      'staff-city@example.com',
      await hashPassword('staff-secret'),
      'staff',
      null,
    );
    const token = await createSession(app.db.pool, account);
    const response = await fetch(`${app.base}/orders`, { headers: { cookie: `session=${token}` } });
    const page = await response.text();
    expect(response.status).toBe(200);
    expect(page).toContain('<th>City</th>');
    expect(rowOf(page, oslo)).toContain('<td>Oslo</td>');
  });
});
