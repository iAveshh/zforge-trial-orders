import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDatabase, type TestDatabase } from './helpers/database.js';
import { addProduct, listProducts, type NewProduct } from '../src/products/store.js';

const PRODUCTS: NewProduct[] = [
  { code: 'BOLT-M6', name: 'Hex bolt M6, box of 100', priceCents: 640, taxRate: 2000, stock: 120, reorderLevel: 0, weightGrams: 0 },
  { code: 'NUT-M6', name: 'Hex nut M6', priceCents: 120, taxRate: 2000, stock: 5, reorderLevel: 0, weightGrams: 0 },
  { code: 'wsh-10', name: 'Washer 10mm', priceCents: 15, taxRate: 2000, stock: 900, reorderLevel: 0, weightGrams: 0 },
  { code: 'PCT-1', name: 'Coating 100% solids', priceCents: 2500, taxRate: 2000, stock: 7, reorderLevel: 0, weightGrams: 0 },
  { code: 'UND_1', name: 'Under_score part', priceCents: 300, taxRate: 2000, stock: 2, reorderLevel: 0, weightGrams: 0 },
  { code: 'ZZ-9', name: 'Plain item', priceCents: 999, taxRate: 2000, stock: 42, reorderLevel: 0, weightGrams: 0 },
];

const codes = (products: { code: string }[]) => products.map((product) => product.code);

describe('product search store', () => {
  let db: TestDatabase;
  beforeAll(async () => {
    db = await createTestDatabase();
    for (const product of PRODUCTS) await addProduct(db.pool, product);
  });
  afterAll(() => db.drop());

  it('matches the name', async () => {
    expect(codes(await listProducts(db.pool, 'bolt'))).toEqual(['BOLT-M6']);
  });

  it('ignores case', async () => {
    expect(await listProducts(db.pool, 'BOLT')).toEqual(await listProducts(db.pool, 'bolt'));
  });

  it('matches the code, ignoring case', async () => {
    expect(codes(await listProducts(db.pool, 'WSH'))).toEqual(['wsh-10']);
  });

  it('matches % and _ literally', async () => {
    expect(codes(await listProducts(db.pool, '%'))).toEqual(['PCT-1']);
    expect(codes(await listProducts(db.pool, '_'))).toEqual(['UND_1']);
  });

  it('matches a part of a name or code', async () => {
    expect(codes(await listProducts(db.pool, '6'))).toEqual(['BOLT-M6', 'NUT-M6']);
  });

  it('does not match the price', async () => {
    expect(await listProducts(db.pool, '640')).toEqual([]);
  });

  it('returns every product for no text or empty text, in the database order', async () => {
    const order = (await db.pool.query('SELECT code FROM products ORDER BY code')).rows.map((row) => row.code);
    expect(codes(await listProducts(db.pool))).toEqual(order);
    expect(codes(await listProducts(db.pool, ''))).toEqual(order);
    expect(order).toHaveLength(PRODUCTS.length);
  });
});
