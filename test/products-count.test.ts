import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { addProduct, type NewProduct } from '../src/products/store.js';

const product = (code: string, name: string): NewProduct => ({
  code,
  name,
  priceCents: 100,
  taxRate: 2000,
  stock: 1,
  reorderLevel: 0,
  weightGrams: 0,
});

const SIX = [
  product('P-1', 'Hex bolt'),
  product('P-2', 'Long bolt'),
  product('P-3', 'Hex nut'),
  product('P-4', 'Washer'),
  product('P-5', 'Screw'),
  product('P-6', 'Anchor'),
];

/** Everything between the search form and the table. */
async function between(app: TestApp, path: string): Promise<string> {
  const page = await app.get(path);
  expect(page.status).toBe(200);
  const match = page.text.match(/<form method="get" action="\/products">[\s\S]*?<\/form>([\s\S]*?)(?:<div class="table">|<p>No products found)/);
  return match![1]!.trim();
}

const sentence = (text: string) => `<p class="count">${text}</p>`;
const rows = async (app: TestApp, path: string) =>
  [...(await app.get(path)).text.matchAll(/<td class="name">([^<]*)<\/td>/g)].map((match) => match[1]!.trim());

describe('product count with six products', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
    for (const one of SIX) await addProduct(app.db.pool, one);
  });
  afterAll(() => app.stop());

  it('says the number with no search (AC1)', async () => {
    expect(await between(app, '/products')).toBe(sentence('6 products'));
  });

  it('says how many were found, with those rows in the table (AC2)', async () => {
    expect(await between(app, '/products?q=bolt')).toBe(sentence('2 of 6 products'));
    expect(await rows(app, '/products?q=bolt')).toEqual(['Hex bolt', 'Long bolt']);
  });

  it('says 0 of the total when nothing matches (AC3)', async () => {
    expect(await between(app, '/products?q=zzz')).toBe(sentence('0 of 6 products'));
  });

  it('keeps the "of" form when every product matches', async () => {
    expect(await between(app, '/products?q=P-')).toBe(sentence('6 of 6 products'));
  });

  it('treats an empty q or spaces only as no search (AC6)', async () => {
    expect(await between(app, '/products?q=')).toBe(sentence('6 products'));
    expect(await between(app, '/products?q=%20%20')).toBe(sentence('6 products'));
  });

  // AC7 is a regression guard: it passes before the change and must still pass after it.
  it('leaves the overview and the API unchanged (AC7)', async () => {
    expect((await app.get('/')).text).toMatch(/<dt><a href="\/products">Products<\/a><\/dt>\s*<dd>6<\/dd>/);
    const api = await app.get('/api/products?q=bolt');
    expect(Object.keys(api.json)).toEqual(['products']);
    expect(api.json.products).toHaveLength(2);
  });
});

describe('product count with no product and with one', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
  });
  afterAll(() => app.stop());

  // One test, because the steps depend on their order: empty first, then one product.
  it('says 0 products, then uses the singular for one (AC4, AC5)', async () => {
    expect(await between(app, '/products')).toBe(sentence('0 products'));
    await addProduct(app.db.pool, SIX[0]!);
    expect(await between(app, '/products')).toBe(sentence('1 product'));
    expect(await between(app, '/products?q=bolt')).toBe(sentence('1 of 1 product'));
    expect(await between(app, '/products?q=zzz')).toBe(sentence('0 of 1 product'));
  });
});
