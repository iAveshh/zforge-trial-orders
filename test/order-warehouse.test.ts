import { afterEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, stockIn } from './helpers/orders.js';

/** Adds a warehouse through the API and answers its id. */
async function warehouse(app: TestApp, name: string): Promise<number> {
  const response = await app.post('/api/warehouses', { name, city: 'Harwick' });
  expect(response.status).toBe(201);
  return response.json.id;
}

/** A draft with one line of the product for each quantity given. */
async function draftWith(app: TestApp, productId: number, quantities: number[]): Promise<number> {
  const order = await newOrder(app);
  for (const quantity of quantities) {
    expect((await app.post(`/api/orders/${order.id}/lines`, { productId, quantity })).status).toBe(201);
  }
  return order.id;
}

/** The quantity of a product in each warehouse, by warehouse name. */
async function quantitiesOf(app: TestApp, productId: number): Promise<Record<string, number>> {
  const rows = (
    await app.db.pool.query(
      `SELECT w.name, ps.quantity FROM product_stock ps JOIN warehouses w ON w.id = ps.warehouse_id
       WHERE ps.product_id = $1`,
      [productId],
    )
  ).rows;
  return Object.fromEntries(rows.map((row: { name: string; quantity: number }) => [row.name, row.quantity]));
}

describe('placing an order chooses its warehouse', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  it.each(['East', 'east'])(
    'picks the first warehouse by name, letter case ignored, that holds the whole order (%s)',
    async (name) => {
      app = await startApp();
      const eastId = await warehouse(app, name);
      const product = await newProduct(app, { stock: 10 });
      await stockIn(app.db.pool, product.id, name, 10);
      const orderId = await draftWith(app, product.id, [4]);

      const placed = await app.post(`/api/orders/${orderId}/place`);
      expect(placed.status).toBe(200);
      expect(placed.json).toMatchObject({ status: 'placed', warehouseId: eastId, warehouseName: name });
      expect(await quantitiesOf(app, product.id)).toEqual({ Main: 10, [name]: 10 });
    },
  );

  it('picks the first warehouse by name when none holds the whole order, and reserves nothing', async () => {
    app = await startApp();
    await warehouse(app, 'East');
    const product = await newProduct(app, { stock: 3 });
    await stockIn(app.db.pool, product.id, 'East', 1);
    const orderId = await draftWith(app, product.id, [5]);

    const placed = await app.post(`/api/orders/${orderId}/place`);
    expect(placed.status).toBe(200);
    expect(placed.json).toMatchObject({ status: 'placed', warehouseName: 'East' });
    expect(await quantitiesOf(app, product.id)).toEqual({ Main: 3, East: 1 });
  });

  it('counts a product with no stock row in a warehouse as 0 there', async () => {
    app = await startApp();
    await warehouse(app, 'East');
    const other = await newProduct(app, { stock: 0 });
    await stockIn(app.db.pool, other.id, 'East', 10);
    const product = await newProduct(app, { stock: 2 });
    const orderId = await draftWith(app, product.id, [1]);

    const placed = await app.post(`/api/orders/${orderId}/place`);
    expect(placed.json).toMatchObject({ warehouseName: 'Main' });
  });

  it('adds up the lines of one product before it compares them with the stock', async () => {
    app = await startApp();
    await warehouse(app, 'East');
    const product = await newProduct(app, { stock: 10 });
    await stockIn(app.db.pool, product.id, 'East', 6);
    // Each line fits East (3 and 4 are at most 6), but the order needs 7 of the product.
    const orderId = await draftWith(app, product.id, [3, 4]);

    const placed = await app.post(`/api/orders/${orderId}/place`);
    expect(placed.json).toMatchObject({ warehouseName: 'Main' });
  });

  it('refuses to place when there is no warehouse, and changes nothing', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 5 });
    const orderId = await draftWith(app, product.id, [2]);
    await app.db.pool.query('DELETE FROM product_stock');
    await app.db.pool.query('DELETE FROM warehouses');

    const response = await app.post(`/api/orders/${orderId}/place`);
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('no_warehouse');
    const order = await app.db.pool.query('SELECT status, placed_at FROM orders WHERE id = $1', [orderId]);
    expect(order.rows[0]).toEqual({ status: 'draft', placed_at: null });
    expect((await app.db.pool.query('SELECT count(*)::int AS n FROM product_stock')).rows[0].n).toBe(0);
  });

  it('answers no_lines, not no_warehouse, for an order without lines', async () => {
    app = await startApp();
    await app.db.pool.query('DELETE FROM warehouses');
    const order = await newOrder(app);

    const response = await app.post(`/api/orders/${order.id}/place`);
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('no_lines');
  });
});
