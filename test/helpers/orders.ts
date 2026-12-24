import type pg from 'pg';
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

/** Sets the quantity of a product in the warehouse with this name, creating its stock row when there is none. */
export async function stockIn(pool: pg.Pool, productId: number, warehouseName: string, quantity: number): Promise<void> {
  const result = await pool.query(
    `INSERT INTO product_stock (product_id, warehouse_id, quantity)
     SELECT $1::integer, id, $3::integer FROM warehouses WHERE name = $2
     ON CONFLICT (product_id, warehouse_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
    [productId, warehouseName, quantity],
  );
  if (result.rowCount === 0) throw new Error(`No warehouse named ${warehouseName}`);
}

/** The id of the warehouse with this name. */
export async function warehouseIdNamed(pool: pg.Pool, name: string): Promise<number> {
  const result = await pool.query('SELECT id FROM warehouses WHERE name = $1', [name]);
  if (!result.rows[0]) throw new Error(`No warehouse named ${name}`);
  return result.rows[0].id;
}

export const SHIPMENT ={ carrier: 'Northern Freight', trackingCode: 'NF-000123' };
