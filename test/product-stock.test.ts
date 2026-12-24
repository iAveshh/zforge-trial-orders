import { afterEach, describe, expect, it, vi } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';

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
