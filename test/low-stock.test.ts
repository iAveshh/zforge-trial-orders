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
