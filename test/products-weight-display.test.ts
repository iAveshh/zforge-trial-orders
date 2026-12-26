import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { newProduct } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(async () => {
  await app.stop();
});

/** The last number cell (the weight) of the product with this code, on the products page. */
async function weightCell(code: string): Promise<string> {
  const page = (await app.get('/products')).text;
  const row = page.split('<tr>').find((part) => part.includes(`<td>${code}</td>`))!;
  return [...row.matchAll(/<td class="number">([^<]*)<\/td>/g)].at(-1)![1]!;
}

describe('weights on the products page', () => {
  it.each([
    ['W-900', 900, '900 g'],
    ['W-999', 999, '999 g'],
    ['W-1000', 1000, '1.0 kg'],
    ['W-1200', 1200, '1.2 kg'],
    ['W-1249', 1249, '1.2 kg'],
    ['W-1250', 1250, '1.3 kg'],
  ])('shows %s (%i g) as %s', async (code, weightGrams, shown) => {
    await newProduct(app, { code, weightGrams });
    expect(await weightCell(code)).toBe(shown);
  });

  it('heads the column "Weight", without a unit', async () => {
    const page = (await app.get('/products')).text;
    expect(page).toContain('<th class="number">Weight</th>');
    expect(page).not.toContain('<th class="number">Weight (g)</th>');
  });

  it('keeps grams in the API', async () => {
    await newProduct(app, { code: 'API-1200', weightGrams: 1200 });
    const listed = (await app.get('/api/products?q=API-1200')).json.products;
    expect(listed[0].weightGrams).toBe(1200);
  });

  it('keeps the product form in grams', async () => {
    expect((await app.get('/products')).text).toContain('<label>Weight (g) <input name="weightGrams"');
    const fields = { code: 'FORM-1500', name: 'Pallet', price: '1.00', taxRate: '20', stock: '1', reorderLevel: '0', weightGrams: '1500' };
    expect((await app.form('/products', fields)).status).toBe(303);
    const listed = (await app.get('/api/products?q=FORM-1500')).json.products;
    expect(listed[0].weightGrams).toBe(1500);
    expect(await weightCell('FORM-1500')).toBe('1.5 kg');
  });
});
