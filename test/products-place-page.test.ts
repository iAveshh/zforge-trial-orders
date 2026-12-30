import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { addProduct, type NewProduct } from '../src/products/store.js';

const product = (code: string, name: string, place: string): NewProduct => ({
  code,
  name,
  priceCents: 100,
  taxRate: 2000,
  stock: 1,
  reorderLevel: 0,
  weightGrams: 0,
  place,
});

describe('products page shows the storage place', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
    // Code order (SP-1 first) is the opposite of place order (the shelf item first), so the order test is meaningful.
    await addProduct(app.db.pool, product('SP-2', 'Shelf item', 'A-03-2'));
    await addProduct(app.db.pool, product('SP-1', 'Loose item', ''));
  });
  afterAll(() => app.stop());

  it('has a read-only Place column after Name, with each place in its row', async () => {
    const page = (await app.get('/products')).text;
    const headers = [...page.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((match) => match[1]);
    expect(headers.slice(headers.indexOf('Name'), headers.indexOf('Name') + 2)).toEqual(['Name', 'Place']);

    expect(page).toMatch(/<td class="name">Shelf item<\/td>\s*<td>A-03-2<\/td>/);
    expect(page).toMatch(/<td class="name">Loose item<\/td>\s*<td><\/td>/);
  });

  it('lists the product with a place before the one without, on the page', async () => {
    const page = (await app.get('/products')).text;
    expect(page.indexOf('Shelf item')).toBeGreaterThan(-1);
    expect(page.indexOf('Shelf item')).toBeLessThan(page.indexOf('Loose item'));
  });

  it('gives the add form no place input', async () => {
    const page = (await app.get('/products')).text;
    const form = page.slice(page.indexOf('<h2>Add a product</h2>'));
    expect(form).not.toContain('name="place"');
  });
});
