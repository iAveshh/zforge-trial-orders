import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildStockRows } from '../src/reports/store.js';
import type { Warehouse } from '../src/warehouses/store.js';
import { startApp, type TestApp } from './helpers/app.js';

const warehouses: Warehouse[] = [
  { id: 1, name: 'Main', city: 'Millbrook', phone: '', hours: '' },
  { id: 2, name: 'North', city: 'Eastford', phone: '', hours: '' },
];

describe('stock report rows', () => {
  it('gives a product with no stock row for a warehouse quantity 0 in that column', () => {
    const rows = buildStockRows(warehouses, [
      { productId: 10, code: 'A', name: 'Alpha', reorderLevel: 0, warehouseId: 1, quantity: 7 },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.quantities).toEqual([7, 0]);
  });

  it('computes the Total as the sum over warehouses', () => {
    const rows = buildStockRows(warehouses, [
      { productId: 10, code: 'A', name: 'Alpha', reorderLevel: 0, warehouseId: 1, quantity: 4 },
      { productId: 10, code: 'A', name: 'Alpha', reorderLevel: 0, warehouseId: 2, quantity: 6 },
    ]);
    expect(rows[0]!.total).toBe(10);
    expect(rows[0]!.quantities).toEqual([4, 6]);
  });

  it('places quantities by warehouse id, not by array position', () => {
    const rows = buildStockRows(warehouses, [
      { productId: 10, code: 'A', name: 'Alpha', reorderLevel: 0, warehouseId: 2, quantity: 3 },
    ]);
    expect(rows[0]!.quantities).toEqual([0, 3]);
  });

  it('sorts low products before every unmarked product, keeping code order within each group', () => {
    // Input is in code order, as the SQL ORDER BY p.code returns it.
    const rows = buildStockRows(warehouses, [
      { productId: 1, code: 'A-FINE', name: 'Fine', reorderLevel: 5, warehouseId: 1, quantity: 50 },
      { productId: 2, code: 'B-LOW', name: 'Low one', reorderLevel: 10, warehouseId: 1, quantity: 4 },
      { productId: 3, code: 'C-LOW', name: 'Low two', reorderLevel: 10, warehouseId: 2, quantity: 2 },
      { productId: 4, code: 'D-FINE', name: 'Fine too', reorderLevel: 0, warehouseId: 1, quantity: 0 },
    ]);
    expect(rows.map((r) => r.code)).toEqual(['B-LOW', 'C-LOW', 'A-FINE', 'D-FINE']);
    expect(rows.map((r) => r.low)).toEqual([true, true, false, false]);
  });

  it('does not mark a product with reorder level 0 and Total 0', () => {
    const rows = buildStockRows(warehouses, [
      { productId: 5, code: 'Z', name: 'Zero', reorderLevel: 0, warehouseId: 1, quantity: 0 },
    ]);
    expect(rows[0]!.low).toBe(false);
  });

  it('gives a product with no stock rows all-zero cells, from a null warehouseId', () => {
    const rows = buildStockRows(warehouses, [
      { productId: 6, code: 'N', name: 'None yet', reorderLevel: 0, warehouseId: null, quantity: 0 },
    ]);
    expect(rows[0]!.quantities).toEqual([0, 0]);
    expect(rows[0]!.total).toBe(0);
  });
});

/** The text of each cell of the table's header row. */
function headerCells(page: string): string[] {
  const head = page.slice(page.indexOf('<thead>'), page.indexOf('</thead>'));
  return [...head.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]!);
}

/** The cells of each row of the table's body, as text. */
function bodyRows(page: string): string[][] {
  const body = page.slice(page.indexOf('<tbody>'), page.indexOf('</tbody>'));
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) =>
    [...row[1]!.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]!),
  );
}

function product(code: string, name: string, stock: number, reorderLevel: number) {
  return { code, name, priceCents: 100, taxRate: 0, stock, reorderLevel, weightGrams: 0 };
}

async function mainId(app: TestApp): Promise<number> {
  const { warehouses } = (await app.get('/api/warehouses')).json;
  return warehouses.find((w: { name: string }) => w.name === 'Main').id;
}

async function addProduct(app: TestApp, fields: ReturnType<typeof product>): Promise<number> {
  const response = await app.post('/api/products', fields);
  expect(response.status).toBe(201);
  return response.json.id;
}

async function setStock(app: TestApp, productId: number, warehouseId: number, quantity: number): Promise<void> {
  expect((await app.post(`/api/products/${productId}/stock`, { warehouseId, quantity })).status).toBe(200);
}

describe('stock report page', () => {
  let app: TestApp;
  let north: number;

  beforeAll(async () => {
    app = await startApp();
    const created = await app.post('/api/warehouses', { name: 'North', city: 'Eastford' });
    expect(created.status).toBe(201);
    north = created.json.id;
    const main = await mainId(app);

    const apple = await addProduct(app, product('SR-A', 'Apple', 0, 0));
    await setStock(app, apple, main, 3);
    const bolt = await addProduct(app, product('SR-B', 'Bolt', 0, 10));
    await setStock(app, bolt, main, 6);
    await setStock(app, bolt, north, 6);
    const cable = await addProduct(app, product('SR-C', 'Cable', 0, 10));
    await setStock(app, cable, main, 4);
    await setStock(app, cable, north, 6);
    const fuse = await addProduct(app, product('SR-F', 'Fuse', 0, 5));
    await setStock(app, fuse, main, 2);
    await setStock(app, fuse, north, 1);
    // A product with no stock rows at all.
    await app.db.pool.query(
      `INSERT INTO products (code, name, price_cents, tax_rate, reorder_level, weight_grams) VALUES ('SR-E', 'Empty', 100, 0, 0, 0)`,
    );
  });
  afterAll(() => app.stop());

  it('answers 200 with the title and one body row per product (AC1)', async () => {
    const response = await app.get('/reports/stock');
    expect(response.status).toBe(200);
    expect(response.text).toContain('<h1>Stock report</h1>');
    expect(bodyRows(response.text)).toHaveLength(5);
  });

  it('counts the products and the out-of-stock ones above the table', async () => {
    const page = (await app.get('/reports/stock')).text;
    const line = page.indexOf('<p class="count">5 products, 1 out of stock</p>');
    expect(line).toBeGreaterThan(-1);
    expect(line).toBeLessThan(page.indexOf('<table>'));
  });

  it('has the headers Code, Name, one per warehouse in id order, then Total (AC2)', async () => {
    const page = (await app.get('/reports/stock')).text;
    expect(headerCells(page)).toEqual(['Code', 'Name', 'Main', 'North', 'Total']);
  });

  it('shows the quantity per warehouse, 0 where there is no row, and the sum as Total (AC3)', async () => {
    const rows = bodyRows((await app.get('/reports/stock')).text);
    const byCode = Object.fromEntries(rows.map((cells) => [cells[0], cells]));
    expect(byCode['SR-A']).toEqual(['SR-A', 'Apple', '3', '0', '3']);
    expect(byCode['SR-B']).toEqual(['SR-B', 'Bolt', '6', '6', '12']);
    expect(byCode['SR-E']).toEqual(['SR-E', 'Empty', '0', '0', '0']);
  });

  it('puts low products first, in code order within the group, and marks only them (AC4, AC5, AC6)', async () => {
    const rows = bodyRows((await app.get('/reports/stock')).text);
    expect(rows.map((cells) => cells[0])).toEqual(['SR-C', 'SR-F', 'SR-A', 'SR-B', 'SR-E']);
    expect(rows[0]).toEqual(['SR-C', 'Cable Low stock', '4', '6', '10']);
    expect(rows[1]).toEqual(['SR-F', 'Fuse Low stock', '2', '1', '3']);
    // Main 6 and North 6 (Total 12, above the level 10) is not marked, though each warehouse is below it.
    expect(rows[3]).toEqual(['SR-B', 'Bolt', '6', '6', '12']);
    // A reorder level of 0 is never marked.
    expect(rows[2]).toEqual(['SR-A', 'Apple', '3', '0', '3']);
    expect(rows[4]).toEqual(['SR-E', 'Empty', '0', '0', '0']);
  });

  it('links to the report from the navigation after the Products link on every page (AC7)', async () => {
    const link = /<a href="\/products">Products<\/a>\s*<a href="\/warehouses">Warehouses<\/a>\s*<a href="\/reports\/stock">Stock report<\/a>/;
    expect((await app.get('/')).text).toMatch(link);
    expect((await app.get('/products')).text).toMatch(link);
    expect((await app.get('/no-such-page')).text).toMatch(link);
  });

  it('changes no stock, product or warehouse rows (AC8)', async () => {
    const snapshot = async () => ({
      products: (await app.db.pool.query('SELECT * FROM products ORDER BY id')).rows,
      warehouses: (await app.db.pool.query('SELECT * FROM warehouses ORDER BY id')).rows,
      stock: (await app.db.pool.query('SELECT * FROM product_stock ORDER BY product_id, warehouse_id')).rows,
    });
    const before = await snapshot();
    expect((await app.get('/reports/stock')).status).toBe(200);
    expect(await snapshot()).toEqual(before);
  });
});

describe('stock report escaping', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
    expect((await app.post('/api/warehouses', { name: '<i>W</i>', city: 'Town' })).status).toBe(201);
    await addProduct(app, product('SR-X', '<b>Bold</b>', 0, 0));
  });
  afterAll(() => app.stop());

  it('shows product and warehouse text escaped, not as markup (AC9)', async () => {
    const page = (await app.get('/reports/stock')).text;
    expect(page).toContain('&lt;b&gt;Bold&lt;/b&gt;');
    expect(page).not.toContain('<b>Bold</b>');
    expect(headerCells(page)).toContain('&lt;i&gt;W&lt;/i&gt;');
    expect(page).not.toContain('<i>W</i>');
  });
});

describe('stock report with no warehouses or no products', () => {
  it('has only Code, Name and Total as headers when there are no warehouses (AC10)', async () => {
    const app = await startApp();
    try {
      await app.db.pool.query('DELETE FROM warehouses');
      const page = (await app.get('/reports/stock')).text;
      expect(headerCells(page)).toEqual(['Code', 'Name', 'Total']);
      expect(bodyRows(page)).toEqual([]);
    } finally {
      await app.stop();
    }
  });

  it('has headers and no body rows when there are no products (AC10)', async () => {
    const app = await startApp();
    try {
      const page = (await app.get('/reports/stock')).text;
      expect(headerCells(page)).toEqual(['Code', 'Name', 'Main', 'Total']);
      expect(page.slice(page.indexOf('<tbody>'), page.indexOf('</tbody>'))).not.toContain('<tr>');
      expect(page).toContain('<p class="count">0 products, 0 out of stock</p>');
    } finally {
      await app.stop();
    }
  });

  it('says product for one, and counts a zero Total as out of stock at any reorder level', async () => {
    const app = await startApp();
    try {
      const stocked = await addProduct(app, product('SR-1', 'One', 0, 0));
      const north = await app.post('/api/warehouses', { name: 'North', city: 'Eastford' });
      expect(north.status).toBe(201);
      // Only in the second warehouse: the count must use the Total, not the first column.
      await setStock(app, stocked, north.json.id, 2);
      expect((await app.get('/reports/stock')).text).toContain('<p class="count">1 product, 0 out of stock</p>');
      await addProduct(app, product('SR-2', 'Two', 0, 5));
      expect((await app.get('/reports/stock')).text).toContain('<p class="count">2 products, 1 out of stock</p>');
    } finally {
      await app.stop();
    }
  });
});
