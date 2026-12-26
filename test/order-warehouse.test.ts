import { afterEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, SHIPMENT, stockIn, warehouseIdNamed } from './helpers/orders.js';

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

  it('refuses to place when no warehouse holds the whole order', async () => {
    app = await startApp();
    await warehouse(app, 'East');
    const product = await newProduct(app, { stock: 3 });
    await stockIn(app.db.pool, product.id, 'East', 1);
    const orderId = await draftWith(app, product.id, [5]);

    const placed = await app.post(`/api/orders/${orderId}/place`);
    expect(placed.status).toBe(409);
    expect(placed.json.error).toEqual({
      code: 'not_enough_stock',
      message: `Not enough stock of ${product.code}: 4 available, 5 needed`,
    });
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

describe('shipping takes the stock from the warehouse of the order', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  it('ships an order placed from East from East only, and leaves Main as it was', async () => {
    app = await startApp();
    await warehouse(app, 'East');
    const product = await newProduct(app, { stock: 10 });
    await stockIn(app.db.pool, product.id, 'East', 10);
    const orderId = await draftWith(app, product.id, [3]);
    expect((await app.post(`/api/orders/${orderId}/place`)).json).toMatchObject({ warehouseName: 'East' });

    const shipped = await app.post(`/api/orders/${orderId}/ship`, SHIPMENT);
    expect(shipped.status).toBe(200);
    expect(shipped.json).toMatchObject({ status: 'shipped', warehouseName: 'East' });
    expect(await quantitiesOf(app, product.id)).toEqual({ Main: 10, East: 7 });
  });

  it('refuses a shipment that the warehouse of the order cannot fill, and changes nothing', async () => {
    app = await startApp();
    await warehouse(app, 'East');
    const product = await newProduct(app, { stock: 10 });
    await stockIn(app.db.pool, product.id, 'East', 5);
    const orderId = await draftWith(app, product.id, [5]);
    expect((await app.post(`/api/orders/${orderId}/place`)).json).toMatchObject({ warehouseName: 'East' });
    // The count in East falls after the order is placed: a count may fall below the reserved pieces.
    await app.post(`/api/products/${product.id}/stock`, { warehouseId: await warehouseIdNamed(app.db.pool, 'East'), quantity: 1 });

    const refused = await app.post(`/api/orders/${orderId}/ship`, SHIPMENT);
    expect(refused.status).toBe(409);
    expect(refused.json.error.code).toBe('not_enough_stock');
    expect(refused.json.error.message).toBe(`Not enough stock of ${product.code} in East: 1 left, 5 needed`);
    expect(await quantitiesOf(app, product.id)).toEqual({ Main: 10, East: 1 });
    const status = await app.db.pool.query('SELECT status FROM orders WHERE id = $1', [orderId]);
    expect(status.rows[0].status).toBe('placed');
  });

  it('ships two orders at the same moment that take the same two products in opposite order', async () => {
    app = await startApp();
    await warehouse(app, 'East');
    const first = await newProduct(app, { stock: 10 });
    const second = await newProduct(app, { stock: 10 });
    await stockIn(app.db.pool, first.id, 'East', 10);
    await stockIn(app.db.pool, second.id, 'East', 10);
    const a = await newOrder(app);
    const b = await newOrder(app);
    // Added in opposite order, so the lines of the two orders name the products the other way round.
    await app.post(`/api/orders/${a.id}/lines`, { productId: first.id, quantity: 2 });
    await app.post(`/api/orders/${a.id}/lines`, { productId: second.id, quantity: 3 });
    await app.post(`/api/orders/${b.id}/lines`, { productId: second.id, quantity: 4 });
    await app.post(`/api/orders/${b.id}/lines`, { productId: first.id, quantity: 5 });
    for (const order of [a, b]) {
      expect((await app.post(`/api/orders/${order.id}/place`)).json).toMatchObject({ warehouseName: 'East' });
    }

    const responses = await Promise.all([a, b].map((order) => app!.post(`/api/orders/${order.id}/ship`, SHIPMENT)));
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(await quantitiesOf(app, first.id)).toEqual({ Main: 10, East: 3 });
    expect(await quantitiesOf(app, second.id)).toEqual({ Main: 10, East: 3 });
  });
});
