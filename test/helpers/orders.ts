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

/** The quantity of a product in Main, the warehouse that shipments take stock from. */
export async function mainStockOf(app: TestApp, productId: number): Promise<number> {
  const result = await app.db.pool.query(
    `SELECT ps.quantity FROM product_stock ps JOIN warehouses w ON w.id = ps.warehouse_id
     WHERE ps.product_id = $1 AND lower(w.name) = 'main'`,
    [productId],
  );
  return result.rows[0].quantity;
}

export const SHIPMENT ={ carrier: 'Northern Freight', trackingCode: 'NF-000123' };
