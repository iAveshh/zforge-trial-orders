import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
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

  it('does not match the stock', async () => {
    // BOLT-M6 has stock 120 and no name or code contains 120.
    expect(await listProducts(db.pool, '120')).toEqual([]);
  });

  it('returns every product for no text or empty text, in the database order', async () => {
    const order = (await db.pool.query('SELECT code FROM products ORDER BY code')).rows.map((row) => row.code);
    expect(codes(await listProducts(db.pool))).toEqual(order);
    expect(codes(await listProducts(db.pool, ''))).toEqual(order);
    expect(order).toHaveLength(PRODUCTS.length);
  });
});

describe('product list sort by name', () => {
  let db: TestDatabase;
  beforeAll(async () => {
    db = await createTestDatabase();
    for (const product of PRODUCTS) await addProduct(db.pool, product);
  });
  afterAll(() => db.drop());

  it('sorts by lower-case name, then by code, when asked', async () => {
    expect(codes(await listProducts(db.pool, '', 'name'))).toEqual(['PCT-1', 'BOLT-M6', 'NUT-M6', 'ZZ-9', 'UND_1', 'wsh-10']);
  });

  it('keeps the code order by default and when the code order is asked', async () => {
    const order = (await db.pool.query('SELECT code FROM products ORDER BY code')).rows.map((row) => row.code);
    expect(codes(await listProducts(db.pool))).toEqual(order);
    expect(codes(await listProducts(db.pool, '', 'code'))).toEqual(order);
  });

  it('orders products whose names differ only in case, or are equal, by code', async () => {
    await addProduct(db.pool, { code: 'ALP-2', name: 'alpha', priceCents: 1, taxRate: 0, stock: 0, reorderLevel: 0, weightGrams: 0 });
    await addProduct(db.pool, { code: 'ALP-1', name: 'ALPHA', priceCents: 1, taxRate: 0, stock: 0, reorderLevel: 0, weightGrams: 0 });
    await addProduct(db.pool, { code: 'SAME-B', name: 'Same name', priceCents: 1, taxRate: 0, stock: 0, reorderLevel: 0, weightGrams: 0 });
    await addProduct(db.pool, { code: 'SAME-A', name: 'Same name', priceCents: 1, taxRate: 0, stock: 0, reorderLevel: 0, weightGrams: 0 });
    const order = codes(await listProducts(db.pool, '', 'name'));
    expect(order.indexOf('ALP-1')).toBeLessThan(order.indexOf('ALP-2'));
    expect(order.indexOf('ALP-2')).toBeLessThan(order.indexOf('BOLT-M6'));
    expect(order.indexOf('SAME-A')).toBeLessThan(order.indexOf('SAME-B'));
  });
});

describe('product search API and route', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
    for (const product of PRODUCTS) await addProduct(app.db.pool, product);
  });
  afterAll(() => app.stop());

  it('returns the matches with the same shape as the full list', async () => {
    const search = await app.get('/api/products?q=bolt');
    expect(search.status).toBe(200);
    expect(codes(search.json.products)).toEqual(['BOLT-M6']);
    const all = await app.get('/api/products');
    const bolt = all.json.products.find((product: { code: string }) => product.code === 'BOLT-M6');
    expect(search.json.products[0]).toEqual(bolt);
  });

  it('ignores case', async () => {
    expect((await app.get('/api/products?q=BOLT')).json).toEqual((await app.get('/api/products?q=bolt')).json);
  });

  it('matches % and _ literally', async () => {
    expect(codes((await app.get('/api/products?q=%25')).json.products)).toEqual(['PCT-1']);
    expect(codes((await app.get('/api/products?q=_')).json.products)).toEqual(['UND_1']);
  });

  it('trims the text, and spaces only show all products', async () => {
    expect((await app.get('/api/products?q=%20bolt%20')).json).toEqual((await app.get('/api/products?q=bolt')).json);
    expect((await app.get('/api/products?q=%20%20')).json.products).toHaveLength(PRODUCTS.length);
  });

  it('lists the products by name, ignoring case, then by code', async () => {
    expect(codes((await app.get('/api/products')).json.products)).toEqual(['PCT-1', 'BOLT-M6', 'NUT-M6', 'ZZ-9', 'UND_1', 'wsh-10']);
  });

  it('keeps the name order when searching, where code order would differ', async () => {
    // Code order would give BOLT-M6 first; the name order gives Coating (PCT-1) first.
    expect(codes((await app.get('/api/products?q=o')).json.products)).toEqual(['PCT-1', 'BOLT-M6', 'UND_1']);
  });

  it('gives one product the same fields as before', async () => {
    const bolt = (await app.get('/api/products?q=bolt')).json.products[0];
    expect(Object.keys(bolt).sort()).toEqual(
      ['available', 'barcode', 'code', 'id', 'name', 'priceCents', 'reorderLevel', 'stock', 'taxRate', 'weightGrams'],
    );
  });

  it('returns all products with no q or an empty q', async () => {
    expect((await app.get('/api/products')).json.products).toHaveLength(PRODUCTS.length);
    expect((await app.get('/api/products?q=')).json.products).toHaveLength(PRODUCTS.length);
  });

  it('refuses a search text that is too long or has a zero byte, on the API', async () => {
    for (const path of [`/api/products?q=${'x'.repeat(201)}`, '/api/products?q=a%00b']) {
      const response = await app.get(path);
      expect(response.status).toBe(400);
      expect(response.json.error).toEqual({ code: 'invalid_input', message: expect.any(String) });
    }
  });

  it('accepts a search text of exactly 200 characters, and measures it after trimming', async () => {
    expect((await app.get(`/api/products?q=${'x'.repeat(200)}`)).status).toBe(200);
    expect((await app.get(`/api/products?q=${encodeURIComponent(` ${'x'.repeat(200)} `)}`)).status).toBe(200);
  });

  it('answers a request whose path starts with two slashes, then keeps serving', async () => {
    expect((await app.get('//')).status).toBe(404);
    expect((await app.get('/products')).status).toBe(200);
  });

  it('matches a plus sign sent as %2B', async () => {
    await addProduct(app.db.pool, { code: 'CLIP+10', name: 'Clip plus ten', priceCents: 50, taxRate: 2000, stock: 3, reorderLevel: 0, weightGrams: 0 });
    expect(codes((await app.get('/api/products?q=%2B10')).json.products)).toEqual(['CLIP+10']);
  });
});

describe('product search page with no products', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
  });
  afterAll(() => app.stop());

  it('keeps the empty table with no search or only spaces (AC5)', async () => {
    for (const path of ['/products', '/products?q=%20%20']) {
      const page = await app.get(path);
      expect(page.text).toContain('<table');
      expect(page.text).not.toContain('No products found');
    }
  });
});

describe('product search page', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
    for (const product of PRODUCTS) await addProduct(app.db.pool, product);
    await addProduct(app.db.pool, { ...PRODUCTS[0]!, code: 'TAG-1', name: '<i>tag</i>' });
  });
  afterAll(() => app.stop());

  it('filters the table and keeps the text in the search box', async () => {
    const page = await app.get('/products?q=bolt');
    expect(page.status).toBe(200);
    expect(page.text).toContain('<form method="get" action="/products">');
    expect(page.text).toContain('<input type="search" name="q" value="bolt" />');
    expect(page.text).toContain('<button>Search</button>');
    expect(page.text).toContain('BOLT-M6');
    expect(page.text).not.toContain('NUT-M6');
    expect(page.text).not.toContain('ZZ-9');
  });

  it('shows the search text as text, not as markup', async () => {
    const page = await app.get('/products?q=%3Cb%3Ebold%3C%2Fb%3E');
    expect(page.text).toContain('&lt;b&gt;bold&lt;/b&gt;');
    expect(page.text).not.toContain('<b>bold</b>');
  });

  it('keeps a quote in the search text inside the search box', async () => {
    for (const [text, escaped] of [
      ['x" autofocus onfocus="alert(1)', 'x&quot; autofocus onfocus=&quot;alert(1)'],
      ['1/2"', '1/2&quot;'],
    ] as const) {
      const page = await app.get(`/products?q=${encodeURIComponent(text)}`);
      expect(page.text).toContain(`<input type="search" name="q" value="${escaped}" />`);
      expect(page.text).toContain(`<p>No products found for "${escaped}"</p>`);
    }
  });

  it('shows a product name as text, not as markup', async () => {
    const page = await app.get('/products');
    expect(page.text).toContain('&lt;i&gt;tag&lt;/i&gt;');
    expect(page.text).not.toContain('<i>tag</i>');
  });

  it('lists every product and leaves the search box empty with no q', async () => {
    const page = await app.get('/products');
    expect(page.text).toContain('<input type="search" name="q" value="" />');
    expect(page.text).toContain('NUT-M6');
    expect(page.text).toContain('ZZ-9');
  });

  it('lists the rows of the page in the same name order as the API', async () => {
    const page = await app.get('/products');
    const positions = ['PCT-1', 'BOLT-M6', 'NUT-M6', 'ZZ-9', 'UND_1', 'wsh-10'].map((code) => page.text.indexOf(`<td>${code}</td>`));
    expect(positions.every((position) => position > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('keeps the name order on the page when searching, where code order would differ', async () => {
    // Code order would give BOLT-M6 first; the name order gives Coating (PCT-1) first.
    const page = await app.get('/products?q=o');
    const positions = ['PCT-1', 'BOLT-M6', 'UND_1'].map((code) => page.text.indexOf(`<td>${code}</td>`));
    expect(positions.every((position) => position > 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('says no product was found, for the trimmed text, without a table (AC1, AC2)', async () => {
    for (const path of ['/products?q=zzz', '/products?q=%20zzz%20']) {
      const page = await app.get(path);
      expect(page.status).toBe(200);
      expect(page.text).toContain('<p>No products found for "zzz"</p>');
      expect(page.text).not.toContain('<table');
      expect(page.text).not.toContain('<div class="table">');
    }
  });

  it('shows markup in the search text as text in the message (AC3)', async () => {
    const page = await app.get('/products?q=%3Cb%3Ebold%3C%2Fb%3E');
    expect(page.text).toContain('<p>No products found for "&lt;b&gt;bold&lt;/b&gt;"</p>');
  });

  it('shows the table and no message when the search finds products (AC4)', async () => {
    const page = await app.get('/products?q=bolt');
    expect(page.text).toContain('<table');
    expect(page.text).not.toContain('No products found');
  });

  it('shows the table and no message with no search or only spaces (AC5)', async () => {
    for (const path of ['/products', '/products?q=%20%20']) {
      const page = await app.get(path);
      expect(page.text).toContain('<table');
      expect(page.text).not.toContain('No products found');
    }
  });

  it('refuses a search text that is too long or has a zero byte, on the page', async () => {
    const long = await app.get(`/products?q=${'x'.repeat(201)}`);
    expect(long.status).toBe(400);
    expect(long.text).toContain('Search is too long (at most 200 characters)');
    expect(long.text).not.toContain('<table');
    const zero = await app.get('/products?q=a%00b');
    expect(zero.status).toBe(400);
    expect(zero.text).toContain('Search has a character that is not allowed');
    expect(zero.text).not.toContain('<table');
  });
});
