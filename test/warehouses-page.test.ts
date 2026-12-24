import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../src/http/errors.js';
import { getWarehouse, listWarehouseProducts } from '../src/warehouses/store.js';
import { startApp, type TestApp } from './helpers/app.js';

function product(code: string, name: string) {
  return { code, name, priceCents: 100, taxRate: 0, stock: 0, reorderLevel: 0, weightGrams: 0 };
}

async function mainId(app: TestApp): Promise<number> {
  const { warehouses } = (await app.get('/api/warehouses')).json;
  return warehouses.find((w: { name: string }) => w.name === 'Main').id;
}

async function addProduct(app: TestApp, code: string, name: string): Promise<number> {
  const response = await app.post('/api/products', product(code, name));
  expect(response.status).toBe(201);
  return response.json.id;
}

async function setStock(app: TestApp, productId: number, warehouseId: number, quantity: number): Promise<void> {
  expect((await app.post(`/api/products/${productId}/stock`, { warehouseId, quantity })).status).toBe(200);
}

describe('warehouse store reads', () => {
  let app: TestApp;
  let main: number;
  let north: number;

  beforeAll(async () => {
    app = await startApp();
    main = await mainId(app);
    north = (await app.post('/api/warehouses', { name: 'North', city: 'Eastford' })).json.id;

    // Bolt has a row in Main with quantity 0.
    const bolt = await addProduct(app, 'WR-B', 'Bolt');
    await setStock(app, bolt, main, 0);
    // Cable has a row only in North.
    const cable = await addProduct(app, 'WR-C', 'Cable');
    await app.db.pool.query('DELETE FROM product_stock WHERE product_id = $1 AND warehouse_id = $2', [cable, main]);
    await setStock(app, cable, north, 5);
    // Apple has a row in Main with quantity 3.
    const apple = await addProduct(app, 'WR-A', 'Apple');
    await setStock(app, apple, main, 3);
  });
  afterAll(() => app.stop());

  it('reads one warehouse by id', async () => {
    expect(await getWarehouse(app.db.pool, main)).toEqual({ id: main, name: 'Main', city: 'Millbrook' });
  });

  it('refuses an unknown warehouse with 404 not_found', async () => {
    const error = await getWarehouse(app.db.pool, 999999).then(
      () => undefined,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(404);
    expect((error as AppError).code).toBe('not_found');
    expect((error as AppError).message).toBe('Warehouse not found');
  });

  it('lists the products of one warehouse ordered by code, including quantity 0 and no other warehouse', async () => {
    expect(await listWarehouseProducts(app.db.pool, main)).toEqual([
      { id: expect.any(Number), code: 'WR-A', name: 'Apple', quantity: 3 },
      { id: expect.any(Number), code: 'WR-B', name: 'Bolt', quantity: 0 },
    ]);
  });
});
