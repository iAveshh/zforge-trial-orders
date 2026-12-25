import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newProduct, placedOrder } from './helpers/orders.js';

let service: Running;
let app: TestApp;
let productId: number;
beforeAll(async () => {
  service = await startInvoiceService();
  app = await startApp({ invoiceServiceUrl: service.url });
  productId = (await newProduct(app, { priceCents: 1250, taxRate: 2000, stock: 100 })).id;
});
afterAll(async () => {
  await app.stop();
  await service.stop();
});

/** A new customer and a draft order for it, made through the API with the given body fields. */
async function draftWith(fields: Record<string, unknown> = {}) {
  const customer = (await app.post('/api/customers', CUSTOMER)).json;
  return app.post('/api/orders', { customerId: customer.id, note: '', ...fields });
}

const orderCount = async () => (await app.db.pool.query('SELECT count(*)::int AS n FROM orders')).rows[0].n as number;

/** The order with this id in the API list. */
async function listed(id: number) {
  return (await app.get('/api/orders')).json.orders.find((order: { id: number }) => order.id === id);
}

describe('discount code in the API', () => {
  it('stores the code and returns it in the answer and in the list', async () => {
    const response = await draftWith({ discountCode: 'FLYER-2026' });
    expect(response.status).toBe(201);
    expect(response.json).toMatchObject({ discountCode: 'FLYER-2026' });
    expect(await listed(response.json.id)).toMatchObject({ discountCode: 'FLYER-2026' });
  });

  it('returns null for no code, and for a blank code', async () => {
    const none = await draftWith();
    const blank = await draftWith({ discountCode: '   ' });
    expect(none.json.discountCode).toBeNull();
    expect(blank.json.discountCode).toBeNull();
    expect(await listed(none.json.id)).toMatchObject({ discountCode: null });
    expect(await listed(blank.json.id)).toMatchObject({ discountCode: null });
  });

  it('accepts a code of exactly 20 characters and refuses one of 21, creating no order', async () => {
    const twenty = 'A'.repeat(20);
    const accepted = await draftWith({ discountCode: twenty });
    expect(accepted.status).toBe(201);
    expect(accepted.json.discountCode).toBe(twenty);

    const before = await orderCount();
    const refused = await draftWith({ discountCode: 'A'.repeat(21) });
    expect(refused.status).toBe(400);
    expect(refused.json.error.code).toBe('invalid_input');
    expect(await orderCount()).toBe(before);
  });

  it('gives orders with and without a code the same prices, totals and invoice', async () => {
    const withCode = await draftWith({ discountCode: 'FLYER-2026' });
    const withoutCode = await draftWith();
    for (const order of [withCode, withoutCode]) {
      await app.post(`/api/orders/${order.json.id}/lines`, { productId, quantity: 2 });
    }
    const placed = [
      (await app.post(`/api/orders/${withCode.json.id}/place`)).json,
      (await app.post(`/api/orders/${withoutCode.json.id}/place`)).json,
    ];
    const lineTerms = (order: { lines: { quantity: number; unitPriceCents: number; taxRate: number }[] }) =>
      order.lines.map(({ quantity, unitPriceCents, taxRate }) => ({ quantity, unitPriceCents, taxRate }));
    expect(lineTerms(placed[0])).toEqual(lineTerms(placed[1]));

    const [invoiceWith, invoiceWithout] = [
      (await app.post(`/api/orders/${withCode.json.id}/invoice`)).json,
      (await app.post(`/api/orders/${withoutCode.json.id}/invoice`)).json,
    ];
    expect(invoiceWith).toMatchObject({ netCents: invoiceWithout.netCents, taxCents: invoiceWithout.taxCents });
    expect(invoiceWith.totalCents).toBe(invoiceWithout.totalCents);
  });

  it('shows null for an order made with no code, as for an order made before the change', async () => {
    const order = await placedOrder(app, productId);
    expect(await listed(order.id)).toMatchObject({ discountCode: null });
  });
});

describe('discount code in the new-order form', () => {
  const customerOrderCount = async (customerId: number) =>
    (await app.db.pool.query('SELECT count(*)::int AS n FROM orders WHERE customer_id = $1', [customerId])).rows[0]
      .n as number;

  it('has a discount code input of at most 20 characters', async () => {
    await app.post('/api/customers', CUSTOMER);
    const page = await app.get('/orders/new');
    expect(page.text).toMatch(/<input[^>]*name="discountCode"[^>]*maxlength="20"/);
  });

  it('creates the order with the code from the form and redirects to it', async () => {
    const customer = (await app.post('/api/customers', CUSTOMER)).json;
    const response = await app.form('/orders', { customerId: String(customer.id), discountCode: 'FORM-2026' });
    const created = (await app.get('/api/orders')).json.orders.find(
      (order: { customerId: number }) => order.customerId === customer.id,
    );
    expect(created).toMatchObject({ discountCode: 'FORM-2026' });
    expect(response.status).toBe(303);
    expect(response.location).toBe(`/orders/${created.id}`);
  });

  it('refuses a code of 21 characters with the form message, creating no order', async () => {
    const customer = (await app.post('/api/customers', CUSTOMER)).json;
    const before = await customerOrderCount(customer.id);
    const response = await app.form('/orders', { customerId: String(customer.id), discountCode: 'A'.repeat(21) });
    expect(response.status).toBe(400);
    expect(response.text).toContain('Discount code is too long (at most 20 characters)');
    expect(await customerOrderCount(customer.id)).toBe(before);
  });
});
