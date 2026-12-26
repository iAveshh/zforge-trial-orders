import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newProduct } from './helpers/orders.js';

let service: Running;
let app: TestApp;
let productId: number;
beforeAll(async () => {
  service = await startInvoiceService();
  app = await startApp({ invoiceServiceUrl: service.url });
  productId = (await newProduct(app, { stock: 100 })).id;
});
afterAll(async () => {
  await app.stop();
  await service.stop();
});

/** An invoice of a new customer's order with one line per quantity. */
const invoiceOf = async (quantities: number[]) => {
  const customerId: number = (await app.post('/api/customers', CUSTOMER)).json.id;
  const order = (await app.post('/api/orders', { customerId, note: '' })).json;
  for (const quantity of quantities) await app.post(`/api/orders/${order.id}/lines`, { productId, quantity });
  await app.post(`/api/orders/${order.id}/place`);
  const id: number = (await app.post(`/api/orders/${order.id}/invoice`)).json.id;
  return { id, customerId };
};

/** The page has exactly this count line, and it comes before the table of products. */
const expectCount = (page: string, text: string) => {
  const paragraph = `<p class="count">${text}</p>`;
  expect(page.split('class="count"')).toHaveLength(2);
  expect(page).toContain(paragraph);
  expect(page.indexOf(paragraph)).toBeLessThan(page.indexOf('<div class="table">'));
};

describe('pieces on the invoice page', () => {
  it('shows the sum of the quantities above the table (AC1)', async () => {
    const invoice = await invoiceOf([5, 7]);
    expectCount((await app.get(`/invoices/${invoice.id}`)).text, '12 pieces');
  });

  it('says 1 piece for a sum of one (AC2)', async () => {
    const invoice = await invoiceOf([1]);
    expectCount((await app.get(`/invoices/${invoice.id}`)).text, '1 piece');
  });

  it('shows the same line to the customer who owns the invoice (AC3)', async () => {
    const invoice = await invoiceOf([2, 1]);
    const accountId = await createAccount(
      app.db.pool,
      'pieces@example.com',
      await hashPassword('customer-secret'),
      'customer',
      invoice.customerId,
    );
    const answer = await send(app, 'GET', `/invoices/${invoice.id}`, await createSession(app.db.pool, accountId));
    expect(answer.status).toBe(200);
    expectCount(answer.text, '3 pieces');
    expectCount((await app.get(`/invoices/${invoice.id}`)).text, '3 pieces'); // staff see the same line
  });
});
