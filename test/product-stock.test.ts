import type pg from 'pg';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { placedOrder, SHIPMENT } from './helpers/orders.js';

const product = (code: string, stock = 0) => ({
  code,
  name: `Item ${code}`,
  priceCents: 100,
  taxRate: 2000,
  stock,
  reorderLevel: 0,
  weightGrams: 0,
});

describe('stock per warehouse API', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    vi.restoreAllMocks();
    await app?.stop();
    app = undefined;
  });

  /** The id of the Main warehouse, as the database has it. */
  async function mainId(): Promise<number> {
    return (await app!.db.pool.query(`SELECT id FROM warehouses WHERE lower(name) = 'main'`)).rows[0].id;
  }

  /** A product and a second warehouse, North. */
  async function setUp(): Promise<{ productId: number; mainId: number; northId: number }> {
    const created = await app!.post('/api/products', product('STK-1'));
    expect(created.status).toBe(201);
    const north = await app!.post('/api/warehouses', { name: 'North', city: 'Eastford' });
    expect(north.status).toBe(201);
    return { productId: created.json.id, mainId: await mainId(), northId: north.json.id };
  }

  const stockRows = async () => (await app!.db.pool.query('SELECT count(*)::int AS n FROM product_stock')).rows[0].n;

  it('lists every warehouse in id order, with 0 where there is no count', async () => {
    app = await startApp();
    const { productId, mainId: main, northId } = await setUp();
    expect((await app.post(`/api/products/${productId}/stock`, { warehouseId: northId, quantity: 4 })).status).toBe(200);

    const response = await app.get(`/api/products/${productId}/stock`);
    expect(response.status).toBe(200);
    expect(response.json).toEqual({
      stock: [
        { warehouseId: main, name: 'Main', quantity: 0 },
        { warehouseId: northId, name: 'North', quantity: 4 },
      ],
    });
  });

  it('sets the counted quantity, replaces an earlier count, and creates the row when there is none', async () => {
    app = await startApp();
    const { productId, northId } = await setUp();

    const created = await app.post(`/api/products/${productId}/stock`, { warehouseId: northId, quantity: 40 });
    expect(created.status).toBe(200);
    expect(created.json).toEqual({ warehouseId: northId, name: 'North', quantity: 40 });

    const replaced = await app.post(`/api/products/${productId}/stock`, { warehouseId: northId, quantity: 12 });
    expect(replaced.json).toEqual({ warehouseId: northId, name: 'North', quantity: 12 });
    const rows = await app.db.pool.query('SELECT quantity FROM product_stock WHERE warehouse_id = $1', [northId]);
    expect(rows.rows).toEqual([{ quantity: 12 }]);
  });

  it('answers 404 not_found for an unknown product on GET and POST, and changes nothing', async () => {
    app = await startApp();
    const { mainId: main } = await setUp();
    const before = await stockRows();

    const get = await app.get('/api/products/999999/stock');
    expect(get.status).toBe(404);
    expect(get.json.error).toEqual({ code: 'not_found', message: expect.any(String) });

    const post = await app.post('/api/products/999999/stock', { warehouseId: main, quantity: 5 });
    expect(post.status).toBe(404);
    expect(post.json.error.code).toBe('not_found');
    expect(await stockRows()).toBe(before);
  });

  it('answers 404 not_found naming warehouseId for an unknown warehouse, and changes nothing', async () => {
    app = await startApp();
    const { productId } = await setUp();
    const before = await stockRows();

    const response = await app.post(`/api/products/${productId}/stock`, { warehouseId: 999999, quantity: 5 });
    expect(response.status).toBe(404);
    expect(response.json.error.code).toBe('not_found');
    expect(response.json.error.message).toContain('warehouseId');
    expect(await stockRows()).toBe(before);
  });

  it('checks the product first when the product and the warehouse are both unknown', async () => {
    app = await startApp();
    const response = await app.post('/api/products/999999/stock', { warehouseId: 999999, quantity: 5 });
    expect(response.status).toBe(404);
    expect(response.json.error.message).not.toContain('warehouseId');
  });

  it('refuses a missing, fractional, negative or too large quantity with 400, and changes nothing', async () => {
    app = await startApp();
    const { productId, mainId: main } = await setUp();
    const before = await stockRows();
    const bodies = [{ warehouseId: main }, { warehouseId: main, quantity: 1.5 }, { warehouseId: main, quantity: -1 }, { warehouseId: main, quantity: 1000001 }];
    for (const body of bodies) {
      const response = await app.post(`/api/products/${productId}/stock`, body);
      expect(response.status).toBe(400);
      expect(response.json.error.code).toBe('invalid_input');
      expect(response.json.error.message).toContain('quantity');
    }
    expect(await stockRows()).toBe(before);
  });

  it('refuses a missing, zero, too large or non-numeric warehouseId with 400', async () => {
    app = await startApp();
    const { productId } = await setUp();
    const before = await stockRows();
    const bodies = [{ quantity: 5 }, { warehouseId: 0, quantity: 5 }, { warehouseId: 2147483648, quantity: 5 }, { warehouseId: 'x', quantity: 5 }];
    for (const body of bodies) {
      const response = await app.post(`/api/products/${productId}/stock`, body);
      expect(response.status).toBe(400);
      expect(response.json.error.code).toBe('invalid_input');
      expect(response.json.error.message).toContain('warehouseId');
    }
    expect(await stockRows()).toBe(before);
  });

  it('writes a new count in one statement that names product_stock', async () => {
    app = await startApp();
    const { productId, northId } = await setUp();
    const pool = app.db.pool;
    const query = vi.spyOn(pool, 'query');

    const response = await app.post(`/api/products/${productId}/stock`, { warehouseId: northId, quantity: 7 });
    expect(response.status).toBe(200);
    const statements = query.mock.calls.map(([sql]) => String(sql));
    const stockStatements = statements.filter((sql) => sql.includes('product_stock'));
    expect(stockStatements).toHaveLength(1);
    expect(stockStatements[0]).toMatch(/ON CONFLICT \(product_id, warehouse_id\)/);
  });
});

/** The quantity of a product in each warehouse, by warehouse name. */
async function quantities(app: TestApp, productId: number): Promise<Record<string, number>> {
  const rows = (
    await app.db.pool.query(
      `SELECT w.name, ps.quantity FROM product_stock ps JOIN warehouses w ON w.id = ps.warehouse_id
       WHERE ps.product_id = $1`,
      [productId],
    )
  ).rows;
  return Object.fromEntries(rows.map((row: { name: string; quantity: number }) => [row.name, row.quantity]));
}

/** The count of low-stock products on the overview page. */
async function overviewLowCount(app: TestApp): Promise<number> {
  const match = (await app.get('/')).text.match(/<dt><a href="\/products">Low stock<\/a><\/dt>\s*<dd>(\d+)<\/dd>/);
  return Number(match![1]);
}

describe('stock of new products, sums and shipments', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    vi.restoreAllMocks();
    await app?.stop();
    app = undefined;
  });

  it('stores the stock of a new product in Main, and answers it as a number', async () => {
    app = await startApp();
    const created = await app.post('/api/products', product('NEW-1', 12));
    expect(created.status).toBe(201);
    expect(created.json.stock).toBe(12);
    expect(await quantities(app, created.json.id)).toEqual({ Main: 12 });
    const listed = (await app.get('/api/products')).json.products.find((p: { code: string }) => p.code === 'NEW-1');
    expect(listed.stock).toBe(12);
  });

  it('writes no stock row when the product code is taken', async () => {
    app = await startApp();
    await app.post('/api/products', product('DUP-1', 3));
    const before = (await app.db.pool.query('SELECT count(*)::int AS n FROM product_stock')).rows[0].n;
    const again = await app.post('/api/products', product('DUP-1', 9));
    expect(again.status).toBe(409);
    expect(again.json.error.code).toBe('code_taken');
    expect((await app.db.pool.query('SELECT count(*)::int AS n FROM product_stock')).rows[0].n).toBe(before);
  });

  it('shows the sum over all warehouses in the API and on the products page', async () => {
    app = await startApp();
    const created = await app.post('/api/products', product('SUM-1', 5));
    const north = await app.post('/api/warehouses', { name: 'North', city: 'Eastford' });
    expect((await app.post(`/api/products/${created.json.id}/stock`, { warehouseId: north.json.id, quantity: 7 })).status).toBe(200);

    const listed = (await app.get('/api/products')).json.products.find((p: { code: string }) => p.code === 'SUM-1');
    expect(listed.stock).toBe(12);
    const row = (await app.get('/products')).text.match(/SUM-1[\s\S]*?<\/tr>/)![0];
    expect(row).toContain('<td class="number">12</td>');
  });

  it('counts a product low on the overview by its summed stock', async () => {
    app = await startApp();
    const before = await overviewLowCount(app);
    const created = await app.post('/api/products', { ...product('LOWSUM-1', 9), reorderLevel: 10 });
    const north = await app.post('/api/warehouses', { name: 'North', city: 'Eastford' });
    const productId = created.json.id;
    const northId = north.json.id;

    await app.post(`/api/products/${productId}/stock`, { warehouseId: northId, quantity: 1 });
    expect(await overviewLowCount(app)).toBe(before + 1);

    await app.post(`/api/products/${productId}/stock`, { warehouseId: northId, quantity: 4 });
    expect(await overviewLowCount(app)).toBe(before);
  });

  it('ships from the warehouse the order was placed from, and leaves another warehouse as it was', async () => {
    app = await startApp();
    const created = await app.post('/api/products', product('SHIP-1', 10));
    const east = await app.post('/api/warehouses', { name: 'East', city: 'Harwick' });
    await app.post(`/api/products/${created.json.id}/stock`, { warehouseId: east.json.id, quantity: 5 });
    // East sorts before Main and holds 3, so the order is placed from East.
    const order = await placedOrder(app, created.json.id, 3);
    expect(order.warehouseName).toBe('East');

    const shipped = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect(shipped.status).toBe(200);
    expect(await quantities(app, created.json.id)).toEqual({ Main: 10, East: 2 });
  });

  it('refuses a shipment the order warehouse cannot fill, even when Main has enough', async () => {
    app = await startApp();
    const created = await app.post('/api/products', product('SHORT-1', 10));
    const east = await app.post('/api/warehouses', { name: 'East', city: 'Harwick' });
    await app.post(`/api/products/${created.json.id}/stock`, { warehouseId: east.json.id, quantity: 5 });
    const order = await placedOrder(app, created.json.id, 5);
    expect(order.warehouseName).toBe('East');
    // The count in East falls after the order is placed; a count may fall below the reserved pieces.
    await app.post(`/api/products/${created.json.id}/stock`, { warehouseId: east.json.id, quantity: 1 });

    const refused = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect(refused.status).toBe(409);
    expect(refused.json.error.code).toBe('not_enough_stock');
    expect(refused.json.error.message).toBe(`Not enough stock of ${created.json.code} in East: 1 left, 5 needed`);
    expect(await quantities(app, created.json.id)).toEqual({ Main: 10, East: 1 });
    const status = await app.db.pool.query('SELECT status FROM orders WHERE id = $1', [order.id]);
    expect(status.rows[0].status).toBe('placed');
  });
});

/** Waits until at least `count` statements wait for a lock in the test database. */
async function waitForLockWaiters(pool: pg.Pool, count: number): Promise<void> {
  for (let attempt = 0; attempt < 500; attempt++) {
    const waiting = await pool.query(
      `SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()`,
    );
    if (waiting.rows[0].n >= count) return;
    await new Promise((done) => setTimeout(done, 10));
  }
  throw new Error(`no ${count} statements waited for a lock`);
}

describe('a count that races a shipment', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** A product with 10 in Main and a placed order for 3 of it, plus the ids. */
  async function race(): Promise<{ productId: number; mainId: number; orderId: number }> {
    const created = await app!.post('/api/products', product('RACE-1', 10));
    const order = await placedOrder(app!, created.json.id, 3);
    const main = (await app!.db.pool.query(`SELECT id FROM warehouses WHERE lower(name) = 'main'`)).rows[0];
    return { productId: created.json.id, mainId: main.id, orderId: order.id };
  }

  /** Holds the Main row of the product locked until `release` is called, so both actions wait on it. */
  async function holdRow(productId: number, mainId: number) {
    const holder = await app!.db.pool.connect();
    await holder.query('BEGIN');
    await holder.query('SELECT quantity FROM product_stock WHERE product_id = $1 AND warehouse_id = $2 FOR UPDATE', [
      productId,
      mainId,
    ]);
    return async () => {
      await holder.query('COMMIT');
      holder.release();
    };
  }

  it('ends at the count minus the shipped pieces when the shipment commits last (the absolute count is overwritten)', async () => {
    app = await startApp();
    const { productId, mainId, orderId } = await race();
    const release = await holdRow(productId, mainId);
    const count = app.post(`/api/products/${productId}/stock`, { warehouseId: mainId, quantity: 20 });
    await waitForLockWaiters(app.db.pool, 1);
    const ship = app.post(`/api/orders/${orderId}/ship`, SHIPMENT);
    await waitForLockWaiters(app.db.pool, 2);
    await release();
    expect([(await count).status, (await ship).status]).toEqual([200, 200]);
    expect((await quantities(app, productId)).Main).toBe(17);
  });

  it('ends at the count when the count commits last, and never goes negative', async () => {
    app = await startApp();
    const { productId, mainId, orderId } = await race();
    const release = await holdRow(productId, mainId);
    const ship = app.post(`/api/orders/${orderId}/ship`, SHIPMENT);
    await waitForLockWaiters(app.db.pool, 1);
    const count = app.post(`/api/products/${productId}/stock`, { warehouseId: mainId, quantity: 20 });
    await waitForLockWaiters(app.db.pool, 2);
    await release();
    expect([(await ship).status, (await count).status]).toEqual([200, 200]);
    const main = (await quantities(app, productId)).Main;
    expect(main).toBe(20);
    expect(main).toBeGreaterThanOrEqual(0);
  });
});
