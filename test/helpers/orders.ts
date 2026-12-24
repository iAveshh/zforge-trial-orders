import type { TestApp } from './app.js';
import { CUSTOMER, WIDGET } from './fixtures.js';

let codes = 0;

export async function newProduct(app: TestApp, change: Partial<typeof WIDGET> = {}) {
  codes += 1;
  return (await app.post('/api/products', { ...WIDGET, code: `P-${codes}`, ...change })).json;
}

export async function newOrder(app: TestApp, note = '') {
  const customer = (await app.post('/api/customers', CUSTOMER)).json;
  return (await app.post('/api/orders', { customerId: customer.id, note })).json;
}

/** A placed order with one line. */
export async function placedOrder(app: TestApp, productId: number, quantity = 1) {
  const order = await newOrder(app);
  await app.post(`/api/orders/${order.id}/lines`, { productId, quantity });
  return (await app.post(`/api/orders/${order.id}/place`)).json;
}

export async function stockOf(app: TestApp, productId: number): Promise<number> {
  const list = (await app.get('/api/products')).json.products;
  return list.find((product: { id: number }) => product.id === productId).stock;
}

export const SHIPMENT = { carrier: 'Northern Freight', trackingCode: 'NF-000123' };
