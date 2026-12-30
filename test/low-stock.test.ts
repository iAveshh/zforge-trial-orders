import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isLowStock } from '../src/products/store.js';
import { startApp, type TestApp } from './helpers/app.js';

describe('isLowStock', () => {
  it('is true when stock is at or below a positive reorder level', () => {
    expect(isLowStock({ stock: 5, reorderLevel: 5 })).toBe(true);
    expect(isLowStock({ stock: 0, reorderLevel: 5 })).toBe(true);
  });

  it('is false when stock is above the reorder level', () => {
    expect(isLowStock({ stock: 6, reorderLevel: 5 })).toBe(false);
  });

  it('is never true for a reorder level of 0', () => {
    expect(isLowStock({ stock: 0, reorderLevel: 0 })).toBe(false);
  });
});

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

/** The table row of a product: from the last <tr> before its code up to the next </tr>. */
function rowOf(page: string, code: string): string {
  const at = page.indexOf(`<td>${code}</td>`);
  expect(at).toBeGreaterThan(-1);
  return page.slice(page.lastIndexOf('<tr>', at), page.indexOf('</tr>', at));
}

function product(code: string, name: string, stock: number, reorderLevel: number) {
  return { code, name, priceCents: 100, taxRate: 0, stock, reorderLevel, weightGrams: 0 };
}

describe('low stock on the products page', () => {
  it('marks a product at or below its reorder level', async () => {
    expect((await app.post('/api/products', product('LOW-A', 'Low item', 2, 2))).status).toBe(201);
    const page = (await app.get('/products')).text;
    expect(rowOf(page, 'LOW-A')).toContain('Low stock');
  });

  it('does not mark a product above its reorder level', async () => {
    expect((await app.post('/api/products', product('LOW-B', 'Fine item', 9, 2))).status).toBe(201);
    const page = (await app.get('/products')).text;
    expect(rowOf(page, 'LOW-B')).not.toContain('Low stock');
  });

  it('never marks a product with a reorder level of 0', async () => {
    expect((await app.post('/api/products', product('LOW-C', 'Never reordered', 0, 0))).status).toBe(201);
    const page = (await app.get('/products')).text;
    expect(rowOf(page, 'LOW-C')).not.toContain('Low stock');
  });
});

/** The count of low-stock products on the overview page. */
async function overviewLowCount(): Promise<number> {
  const page = (await app.get('/')).text;
  const match = page.match(/<dt><a href="\/products">Low stock<\/a><\/dt>\s*<dd>(\d+)<\/dd>/);
  expect(match).not.toBeNull();
  return Number(match![1]);
}

/** The count of low-stock products as the API data says, with the same rule. */
async function apiLowCount(): Promise<number> {
  const { products } = (await app.get('/api/products')).json;
  return products.filter((p: { stock: number; reorderLevel: number }) => p.reorderLevel > 0 && p.stock <= p.reorderLevel)
    .length;
}

/** The number of low-stock rows on the products page. */
async function pageLowCount(): Promise<number> {
  const page = (await app.get('/products')).text;
  return page.match(/<td class="name">[^<]*Low stock<\/td>/g)?.length ?? 0;
}

describe('low stock on the overview', () => {
  it('shows the count that the API data gives', async () => {
    expect(await overviewLowCount()).toBe(await apiLowCount());
  });

  it('agrees with the number of marked rows on the products page', async () => {
    expect((await app.post('/api/products', product('LOW-D', 'Low item D', 1, 3))).status).toBe(201);
    expect((await app.post('/api/products', product('LOW-E', 'Zero item', 0, 0))).status).toBe(201);
    const count = await overviewLowCount();
    expect(count).toBe(await apiLowCount());
    expect(count).toBe(await pageLowCount());
  });

  it('follows changes in stock and reorder level without other steps', async () => {
    const before = await overviewLowCount();

    await app.db.pool.query(
      `UPDATE product_stock SET quantity = 9 WHERE product_id = (SELECT id FROM products WHERE code = $1)
       AND warehouse_id = (SELECT id FROM warehouses WHERE lower(name) = 'main')`,
      ['LOW-D'],
    );
    expect(await overviewLowCount()).toBe(before - 1);
    expect(rowOf((await app.get('/products')).text, 'LOW-D')).not.toContain('Low stock');

    await app.db.pool.query('UPDATE products SET reorder_level = 9 WHERE code = $1', ['LOW-D']);
    expect(await overviewLowCount()).toBe(before);
    expect(rowOf((await app.get('/products')).text, 'LOW-D')).toContain('Low stock');
  });
});

describe('products JSON contract', () => {
  it('keeps the product fields unchanged and adds no low-stock field', async () => {
    const { products } = (await app.get('/api/products')).json;
    const low = products.find((p: { code: string }) => p.code === 'LOW-A');
    expect(low).toBeDefined();
    expect(Object.keys(low).sort()).toEqual(
<<<<<<< 6aa27163189c14104830f4c34a47d6b83c35cef7
      ['id', 'code', 'name', 'barcode', 'cold', 'priceCents', 'taxRate', 'stock', 'available', 'reorderLevel', 'weightGrams'].sort(),
=======
      ['id', 'code', 'name', 'barcode', 'place', 'priceCents', 'taxRate', 'stock', 'available', 'reorderLevel', 'weightGrams'].sort(),
>>>>>>> 3cf2dc124e8bad9c0bc85121d2276df8f4a11f2d
    );
  });
});
