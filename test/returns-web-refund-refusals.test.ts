import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { listReturns } from '../src/returns/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, SHIPMENT } from './helpers/orders.js';

// The page pays back through the stand-in provider. This file replaces its answer, so the page's
// refusals for a declined or failed refund can be seen.
const provider = vi.hoisted(() => ({ next: 'succeeded' as 'succeeded' | 'declined' | 'error' }));
vi.mock('../src/payments/provider.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/payments/provider.js')>()),
  refund: async () => ({ status: provider.next, reference: 'ref_test' }),
}));

let service: Running;
let app: TestApp;
beforeAll(async () => {
  service = await startInvoiceService();
  app = await startApp({ invoiceServiceUrl: service.url });
});
afterAll(async () => {
  await app.stop();
  await service.stop();
});
beforeEach(() => {
  provider.next = 'succeeded';
});

/** A shipped order with one line; the answer of the ship call. */
async function shippedOneLine() {
  const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
  const order = await newOrder(app);
  await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 3 });
  await app.post(`/api/orders/${order.id}/place`);
  const shipped = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
  expect(shipped.status).toBe(200);
  return shipped.json;
}

/** A return of one piece, unopened, of the first line of the order, with its invoice paid. */
async function paidReturn() {
  const order = await shippedOneLine();
  const response = await app.post(`/api/orders/${order.id}/returns`, {
    condition: 'unopened',
    lines: [{ lineId: order.lines[0].id, quantity: 1 }],
  });
  expect(response.status).toBe(201);
  const invoice = (await app.post(`/api/orders/${order.id}/invoice`)).json;
  const paid = await app.post(`/api/invoices/${invoice.id}/pay`, { cardToken: 'tok_ok' });
  expect(paid.status).toBe(200);
  return { orderId: order.id, returnId: response.json.id as number };
}

describe('pay back from the order page, refused by the provider', () => {
  it('shows refund_declined, saves nothing, and keeps the Pay back button (AC5)', async () => {
    const { orderId, returnId } = await paidReturn();
    provider.next = 'declined';

    const response = await app.form(`/returns/${returnId}/refund`);
    expect(response.status).toBe(409);
    expect(response.text).toContain('The refund was declined');

    const [stored] = await listReturns(app.db.pool, orderId);
    expect(stored!.refundedAt).toBeNull();
    const page = await app.get(`/orders/${orderId}`);
    expect(page.text).toContain('Pay back');
  });

  it('shows refund_failed, saves nothing, and keeps the Pay back button (AC5)', async () => {
    const { orderId, returnId } = await paidReturn();
    provider.next = 'error';

    const response = await app.form(`/returns/${returnId}/refund`);
    expect(response.status).toBe(502);
    expect(response.text).toContain('The payment provider failed. Nothing was refunded');

    const [stored] = await listReturns(app.db.pool, orderId);
    expect(stored!.refundedAt).toBeNull();
    const page = await app.get(`/orders/${orderId}`);
    expect(page.text).toContain('Pay back');
  });
});
