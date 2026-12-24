import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { mainStockOf, newProduct, stockIn, warehouseIdNamed } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
  await app.db.pool.query(`INSERT INTO warehouses (name, city) VALUES ('East', 'Harwick')`);
});
afterAll(() => app.stop());

/** The quantity of a product in the named warehouse, or null when it has no row there. */
async function quantityIn(productId: number, warehouseName: string): Promise<number | null> {
  const result = await app.db.pool.query(
    `SELECT ps.quantity FROM product_stock ps JOIN warehouses w ON w.id = ps.warehouse_id
     WHERE ps.product_id = $1 AND w.name = $2`,
    [productId, warehouseName],
  );
  return result.rows[0]?.quantity ?? null;
}

describe('warehouse test helpers', () => {
  it('finds the id of a warehouse by its name, and refuses a name with no warehouse', async () => {
    const row = await app.db.pool.query(`SELECT id FROM warehouses WHERE name = 'East'`);
    expect(await warehouseIdNamed(app.db.pool, 'East')).toBe(row.rows[0].id);
    await expect(warehouseIdNamed(app.db.pool, 'Nowhere')).rejects.toThrow(/Nowhere/);
  });

  it('sets the stock of a product in the named warehouse, and leaves Main as it was', async () => {
    const product = await newProduct(app, { stock: 10 });
    await stockIn(app.db.pool, product.id, 'East', 6);
    expect(await quantityIn(product.id, 'East')).toBe(6);
    expect(await mainStockOf(app, product.id)).toBe(10);

    // A second call sets the quantity; it does not add to it.
    await stockIn(app.db.pool, product.id, 'East', 4);
    expect(await quantityIn(product.id, 'East')).toBe(4);
    expect(await mainStockOf(app, product.id)).toBe(10);
  });

  it('refuses to stock a warehouse that does not exist', async () => {
    const product = await newProduct(app, { stock: 10 });
    await expect(stockIn(app.db.pool, product.id, 'Nowhere', 1)).rejects.toThrow(/Nowhere/);
  });
});
