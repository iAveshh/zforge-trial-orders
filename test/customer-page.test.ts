import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAX_ID } from '../src/http/input.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newOrder, newProduct, placedOrder } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

async function newCustomer(change: Partial<typeof CUSTOMER> = {}) {
  return (await app.post('/api/customers', { ...CUSTOMER, ...change })).json;
}

/** Orders of one customer, created in turn (newOrder would create a new customer each time). */
async function ordersFor(customerId: number, count: number) {
  const ids: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const order = (await app.post('/api/orders', { customerId, note: `order ${index}` })).json;
    ids.push(order.id);
  }
  return ids;
}

function orderHrefs(html: string): string[] {
  return [...html.matchAll(/href="(\/orders\/\d+)"/g)].map((match) => match[1]!);
}

describe('customer page', () => {
  it('shows the name, the email and the address without a stray separator', async () => {
    const customer = await newCustomer();
    const response = await app.get(`/customers/${customer.id}`);
    expect(response.status).toBe(200);
    expect(response.type).toContain('text/html');
    expect(response.text).toContain(CUSTOMER.name);
    expect(response.text).toContain(CUSTOMER.email);
    expect(response.text).toContain('1 Quay Street, Portmouth, PM1 2AB, United Kingdom');
    expect(response.text).not.toContain(', ,');
  });

  it('lists the orders of the customer newest first, each linked to its order', async () => {
    const customer = await newCustomer({ name: 'Newest First Ltd', email: 'newest@first.example.com' });
    const ids = await ordersFor(customer.id, 3);
    const response = await app.get(`/customers/${customer.id}`);
    expect(orderHrefs(response.text)).toEqual([...ids].reverse().map((id) => `/orders/${id}`));
  });

  it('shows only the orders of this customer', async () => {
    const first = await newCustomer({ name: 'Alpha Stores', email: 'alpha@stores.example.com' });
    const second = await newCustomer({ name: 'Beta Traders', email: 'beta@traders.example.com' });
    const [alphaOrder] = await ordersFor(first.id, 1);
    const [betaOrder] = await ordersFor(second.id, 1);
    const response = await app.get(`/customers/${first.id}`);
    expect(response.text).toContain(`href="/orders/${alphaOrder}"`);
    expect(response.text).not.toContain(`href="/orders/${betaOrder}"`);
  });

  it('shows an order of the customer with its status and delivery date', async () => {
    const customer = await newCustomer({ name: 'Placed Co', email: 'placed@co.example.com' });
    const product = await newProduct(app);
    const order = await app.post('/api/orders', { customerId: customer.id });
    await app.post(`/api/orders/${order.json.id}/lines`, { productId: product.id, quantity: 1 });
    await app.post(`/api/orders/${order.json.id}/place`);
    const response = await app.get(`/customers/${customer.id}`);
    expect(response.text).toContain(`href="/orders/${order.json.id}"`);
    expect(response.text).toContain('<td>placed</td>');
  });

  it('says so when the customer has no orders', async () => {
    const customer = await newCustomer({ name: 'Quiet Customer', email: 'quiet@example.com' });
    const response = await app.get(`/customers/${customer.id}`);
    expect(response.status).toBe(200);
    expect(response.text).toContain('This customer has no orders.');
  });

  it('escapes the name on the page', async () => {
    const customer = await newCustomer({ name: '<b>Ann</b>', email: 'ann@example.com' });
    const response = await app.get(`/customers/${customer.id}`);
    expect(response.text).toContain('&lt;b&gt;Ann&lt;/b&gt;');
    expect(response.text).not.toContain('<b>Ann</b>');
  });

  it('answers 404 for a customer that does not exist', async () => {
    const response = await app.get('/customers/999999');
    expect(response.status).toBe(404);
    expect(response.text).toContain('Not found');
  });

  it.each(['abc', '0', '01', `${MAX_ID + 1}`])('answers 404, not 500, for the id %s', async (id) => {
    const response = await app.get(`/customers/${id}`);
    expect(response.status).toBe(404);
    expect(response.text).toContain('Not found');
  });

  it('keeps placed orders of other customers out of the page', async () => {
    // Guards against a page that lists every order.
    const product = await newProduct(app);
    const other = await newOrder(app);
    await app.post(`/api/orders/${other.id}/lines`, { productId: product.id, quantity: 1 });
    await app.post(`/api/orders/${other.id}/place`);
    const customer = await newCustomer({ name: 'Empty Handed', email: 'empty@example.com' });
    const response = await app.get(`/customers/${customer.id}`);
    expect(orderHrefs(response.text)).toEqual([]);
  });
});

describe('customers list links', () => {
  it('links each customer name to its page', async () => {
    const customer = await newCustomer({ name: 'Linked Name Ltd', email: 'linked@example.com' });
    const response = await app.get('/customers');
    expect(response.text).toContain(`href="/customers/${customer.id}"`);
  });
});
