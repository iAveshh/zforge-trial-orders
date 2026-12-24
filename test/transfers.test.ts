import { afterEach, describe, expect, it } from 'vitest';
import { AppError } from '../src/http/errors.js';
import { readTransfer } from '../src/transfers/input.js';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, SHIPMENT } from './helpers/orders.js';

const valid = { productId: 1, fromWarehouseId: 1, toWarehouseId: 2, quantity: 10 };

/** Runs the reader and returns the AppError it throws; fails the test when it does not throw one. */
function refusal(fields: Record<string, unknown>): AppError {
  try {
    readTransfer(fields);
  } catch (error) {
    if (error instanceof AppError) return error;
    throw error;
  }
  throw new Error('the transfer was accepted');
}

describe('transfers input', () => {
  it('returns the four fields unchanged for valid input', () => {
    expect(readTransfer(valid)).toEqual({ productId: 1, fromWarehouseId: 1, toWarehouseId: 2, quantity: 10 });
  });

  it.each(['productId', 'fromWarehouseId', 'toWarehouseId', 'quantity'])('refuses a missing %s with invalid_input', (key) => {
    const fields: Record<string, unknown> = { ...valid };
    delete fields[key];
    const error = refusal(fields);
    expect(error.status).toBe(400);
    expect(error.code).toBe('invalid_input');
  });

  it('refuses a string where a number is expected', () => {
    const error = refusal({ ...valid, quantity: '1' });
    expect(error.code).toBe('invalid_input');
  });

  it.each([0, -1, 1.5, 1_000_001])('refuses a quantity of %s', (quantity) => {
    expect(refusal({ ...valid, quantity }).code).toBe('invalid_input');
  });

  it('refuses the same warehouse for from and to', () => {
    const error = refusal({ ...valid, fromWarehouseId: 2, toWarehouseId: 2 });
    expect(error.code).toBe('invalid_input');
    expect(error.message).toBe('From and to must be different warehouses');
  });

  it.each([0, 2147483648])('refuses a productId of %s', (productId) => {
    expect(refusal({ ...valid, productId }).code).toBe('invalid_input');
  });
});

const product = (code: string, stock = 0) => ({
  code,
  name: `Item ${code}`,
  priceCents: 100,
  taxRate: 2000,
  stock,
  reorderLevel: 0,
  weightGrams: 0,
});

describe('transfers API', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** A product with 30 in Main and 5 in North, and the ids of both warehouses. */
  async function setUp(): Promise<{ productId: number; mainId: number; northId: number }> {
    const created = await app!.post('/api/products', product('TR-1', 30));
    expect(created.status).toBe(201);
    const north = await app!.post('/api/warehouses', { name: 'North', city: 'Eastford' });
    expect(north.status).toBe(201);
    const productId: number = created.json.id;
    const northId: number = north.json.id;
    expect((await app!.post(`/api/products/${productId}/stock`, { warehouseId: northId, quantity: 5 })).status).toBe(200);
    const main = (await app!.db.pool.query(`SELECT id FROM warehouses WHERE lower(name) = 'main'`)).rows[0];
    return { productId, mainId: main.id, northId };
  }

  /** The stock rows of the product, in warehouse id order. */
  async function rows(productId: number): Promise<{ warehouseId: number; quantity: number }[]> {
    return (
      await app!.db.pool.query(
        'SELECT warehouse_id AS "warehouseId", quantity FROM product_stock WHERE product_id = $1 ORDER BY warehouse_id',
        [productId],
      )
    ).rows;
  }

  const move = (body: Record<string, unknown>) => app!.post('/api/transfers', body);

  it('moves the pieces and answers 201 with the counts after the move', async () => {
    app = await startApp();
    const { productId, mainId, northId } = await setUp();

    const response = await move({ productId, fromWarehouseId: mainId, toWarehouseId: northId, quantity: 10 });
    expect(response.status).toBe(201);
    expect(response.json).toEqual({
      productId,
      fromWarehouseId: mainId,
      toWarehouseId: northId,
      quantity: 10,
      from: { warehouseId: mainId, quantity: 20 },
      to: { warehouseId: northId, quantity: 15 },
    });
    expect(await rows(productId)).toEqual([
      { warehouseId: mainId, quantity: 20 },
      { warehouseId: northId, quantity: 15 },
    ]);
  });

  it('keeps the total over all warehouses unchanged after a successful move', async () => {
    app = await startApp();
    const { productId, mainId, northId } = await setUp();
    const total = async () => (await rows(productId)).reduce((sum, row) => sum + row.quantity, 0);
    const before = await total();

    expect((await move({ productId, fromWarehouseId: northId, toWarehouseId: mainId, quantity: 5 })).status).toBe(201);
    expect(await total()).toBe(before);
  });

  it('counts a source with no row as 0, so a move of 1 answers 409 not_enough_stock', async () => {
    app = await startApp();
    const { productId, mainId } = await setUp();
    const empty = (await app.post('/api/warehouses', { name: 'East', city: 'Eastford' })).json.id;
    const before = await rows(productId);

    const response = await move({ productId, fromWarehouseId: empty, toWarehouseId: mainId, quantity: 1 });
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('not_enough_stock');
    expect(await rows(productId)).toEqual(before);
  });

  it('answers 409 not_enough_stock naming the product, the source and what is left, and changes nothing', async () => {
    app = await startApp();
    const { productId, mainId, northId } = await setUp();
    const before = await rows(productId);

    const response = await move({ productId, fromWarehouseId: mainId, toWarehouseId: northId, quantity: 31 });
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('not_enough_stock');
    expect(response.json.error.message).toContain('TR-1');
    expect(response.json.error.message).toContain('Main');
    expect(response.json.error.message).toContain('30 left');
    expect(await rows(productId)).toEqual(before);
  });

  it('answers 400 invalid_input when the destination would pass 1000000 pieces, and changes nothing', async () => {
    app = await startApp();
    const { productId, mainId, northId } = await setUp();
    expect((await app.post(`/api/products/${productId}/stock`, { warehouseId: northId, quantity: 999995 })).status).toBe(200);
    const before = await rows(productId);

    const response = await move({ productId, fromWarehouseId: mainId, toWarehouseId: northId, quantity: 10 });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
    expect(response.json.error.message).toBe('Destination warehouse would hold more than 1000000 pieces');
    expect(await rows(productId)).toEqual(before);
  });

  it('checks the source first: a short source and a full destination together answer 409, not 400', async () => {
    app = await startApp();
    const { productId, mainId, northId } = await setUp();
    expect((await app.post(`/api/products/${productId}/stock`, { warehouseId: northId, quantity: 999995 })).status).toBe(200);

    const response = await move({ productId, fromWarehouseId: mainId, toWarehouseId: northId, quantity: 31 });
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('not_enough_stock');
  });

  it('answers 404 not_found for an unknown product, and changes nothing', async () => {
    app = await startApp();
    const { mainId, northId } = await setUp();
    const before = await app.db.pool.query('SELECT count(*)::int AS n FROM product_stock');

    const response = await move({ productId: 999999, fromWarehouseId: mainId, toWarehouseId: northId, quantity: 1 });
    expect(response.status).toBe(404);
    expect(response.json.error).toEqual({ code: 'not_found', message: 'Product not found' });
    expect((await app.db.pool.query('SELECT count(*)::int AS n FROM product_stock')).rows[0].n).toBe(before.rows[0].n);
  });

  it('answers 404 not_found for an unknown fromWarehouseId, and changes nothing', async () => {
    app = await startApp();
    const { productId, northId } = await setUp();
    const before = await rows(productId);

    const response = await move({ productId, fromWarehouseId: 999999, toWarehouseId: northId, quantity: 1 });
    expect(response.status).toBe(404);
    expect(response.json.error).toEqual({
      code: 'not_found',
      message: 'fromWarehouseId or toWarehouseId names no warehouse',
    });
    expect(await rows(productId)).toEqual(before);
  });

  it('answers 404 not_found for an unknown toWarehouseId, and changes nothing', async () => {
    app = await startApp();
    const { productId, mainId } = await setUp();
    const before = await rows(productId);

    const response = await move({ productId, fromWarehouseId: mainId, toWarehouseId: 999999, quantity: 1 });
    expect(response.status).toBe(404);
    expect(response.json.error).toEqual({
      code: 'not_found',
      message: 'fromWarehouseId or toWarehouseId names no warehouse',
    });
    expect(await rows(productId)).toEqual(before);
  });

  it('refuses bad fields with 400 invalid_input, and changes nothing', async () => {
    app = await startApp();
    const { productId, mainId, northId } = await setUp();
    const before = await rows(productId);
    const bodies = [
      { productId, fromWarehouseId: mainId, toWarehouseId: northId, quantity: 0 },
      { productId, fromWarehouseId: mainId, toWarehouseId: mainId, quantity: 1 },
      { productId: 0, fromWarehouseId: mainId, toWarehouseId: northId, quantity: 1 },
    ];
    for (const body of bodies) {
      const response = await move(body);
      expect(response.status).toBe(400);
      expect(response.json.error.code).toBe('invalid_input');
    }
    expect(await rows(productId)).toEqual(before);
  });
});

describe('transfers concurrency', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  async function warehouse(name: string): Promise<number> {
    const response = await app!.post('/api/warehouses', { name, city: 'Eastford' });
    expect(response.status).toBe(201);
    return response.json.id;
  }

  async function mainId(): Promise<number> {
    return (await app!.db.pool.query(`SELECT id FROM warehouses WHERE lower(name) = 'main'`)).rows[0].id;
  }

  /** The count of the product in one warehouse; 0 when there is no row. */
  async function countOf(productId: number, warehouseId: number): Promise<number> {
    const result = await app!.db.pool.query(
      'SELECT quantity FROM product_stock WHERE product_id = $1 AND warehouse_id = $2',
      [productId, warehouseId],
    );
    return result.rows[0]?.quantity ?? 0;
  }

  /** The total of the product over all warehouses. */
  async function total(productId: number): Promise<number> {
    const result = await app!.db.pool.query(
      'SELECT coalesce(sum(quantity), 0)::int AS n FROM product_stock WHERE product_id = $1',
      [productId],
    );
    return result.rows[0].n;
  }

  async function negativeRows(): Promise<number> {
    return (await app!.db.pool.query('SELECT count(*)::int AS n FROM product_stock WHERE quantity < 0')).rows[0].n;
  }

  const move = (body: Record<string, unknown>) => app!.post('/api/transfers', body);

  it('lets opposite transfers of one product run at the same time, with rows that exist, without a deadlock', async () => {
    app = await startApp();
    const productId = (await app.post('/api/products', product('CC-1', 0))).json.id;
    const alpha = await warehouse('Alpha');
    const beta = await warehouse('Beta');
    expect((await app.post(`/api/products/${productId}/stock`, { warehouseId: alpha, quantity: 10 })).status).toBe(200);
    expect((await app.post(`/api/products/${productId}/stock`, { warehouseId: beta, quantity: 10 })).status).toBe(200);
    const before = await total(productId);

    // Repeated rounds: a wrong lock order can deadlock only on some interleavings, so one pair is not enough.
    for (let round = 0; round < 20; round++) {
      const [first, second] = await Promise.all([
        move({ productId, fromWarehouseId: alpha, toWarehouseId: beta, quantity: 5 }),
        move({ productId, fromWarehouseId: beta, toWarehouseId: alpha, quantity: 5 }),
      ]);
      expect([first.status, second.status]).toEqual([201, 201]);
    }
    expect(await total(productId)).toBe(before);
    expect(await negativeRows()).toBe(0);
  });

  it('answers both opposite transfers 409 when neither warehouse has a row yet, without a deadlock', async () => {
    app = await startApp();
    const productId = (await app.post('/api/products', product('CC-2', 0))).json.id;
    const alpha = await warehouse('Alpha');
    const beta = await warehouse('Beta');
    const before = await total(productId);

    // Each round starts with no row of this product at all, so each round races two inserts of new rows.
    for (let round = 0; round < 20; round++) {
      await app.db.pool.query('DELETE FROM product_stock WHERE product_id = $1', [productId]);
      const [first, second] = await Promise.all([
        move({ productId, fromWarehouseId: alpha, toWarehouseId: beta, quantity: 5 }),
        move({ productId, fromWarehouseId: beta, toWarehouseId: alpha, quantity: 5 }),
      ]);
      expect(first.status).toBe(409);
      expect(first.json.error.code).toBe('not_enough_stock');
      expect(second.status).toBe(409);
      expect(second.json.error.code).toBe('not_enough_stock');
    }
    expect(await total(productId)).toBe(before);
    expect(await countOf(productId, alpha)).toBe(0);
    expect(await countOf(productId, beta)).toBe(0);
  });

  it('lets a shipment and a transfer race for the same stock in Main: one wins and the totals agree', async () => {
    app = await startApp();
    const sold = (await app.post('/api/products', product('RS-1', 5))).json;
    const other = (await app.post('/api/products', product('RS-2', 10))).json;
    const north = await warehouse('North');
    const main = await mainId();

    const order = await newOrder(app);
    expect((await app.post(`/api/orders/${order.id}/lines`, { productId: sold.id, quantity: 5 })).status).toBeLessThan(300);
    expect((await app.post(`/api/orders/${order.id}/lines`, { productId: other.id, quantity: 1 })).status).toBeLessThan(300);
    await app.post(`/api/orders/${order.id}/place`);
    const placed = await app.db.pool.query('SELECT status FROM orders WHERE id = $1', [order.id]);
    expect(placed.rows[0].status).toBe('placed');

    const before = await total(sold.id);
    const [shipment, transfer] = await Promise.all([
      app.post(`/api/orders/${order.id}/ship`, SHIPMENT),
      move({ productId: sold.id, fromWarehouseId: main, toWarehouseId: north, quantity: 5 }),
    ]);

    // Main holds 5 for two claims of 5, so exactly one of them can succeed.
    expect([[200, 409], [409, 201]]).toContainEqual([shipment.status, transfer.status]);
    if (shipment.status === 200) {
      expect(transfer.json.error.code).toBe('not_enough_stock');
      expect(await total(sold.id)).toBe(before - 5);
      expect(await countOf(sold.id, north)).toBe(0);
    } else {
      expect(shipment.json.error.code).toBe('not_enough_stock');
      expect(await total(sold.id)).toBe(before);
      expect(await countOf(sold.id, main)).toBe(0);
      expect(await countOf(sold.id, north)).toBe(5);
    }
    expect(await negativeRows()).toBe(0);
  });
});
