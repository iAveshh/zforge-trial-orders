import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { WIDGET } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(async () => {
  await app.stop();
});

const add = (code: string, extra: Record<string, unknown> = {}) => app.post('/api/products', { ...WIDGET, code, ...extra });
const listed = async () => (await app.get('/api/products')).json.products as { code: string; cold: boolean }[];

describe('adding a product with the cold mark', () => {
  it('stores a product added without the mark as not cold', async () => {
    const created = await add('CO-1');
    expect(created.status).toBe(201);
    expect(created.json.cold).toBe(false);
  });

  it('keeps true and false as given', async () => {
    const yes = await add('CO-2', { cold: true });
    const no = await add('CO-3', { cold: false });
    expect(yes.status).toBe(201);
    expect(yes.json.cold).toBe(true);
    expect(no.status).toBe(201);
    expect(no.json.cold).toBe(false);
  });

  it.each([null, 'yes', 1])('refuses the cold value %j and adds nothing', async (cold) => {
    const before = (await listed()).length;
    const response = await add('CO-BAD', { cold });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
    expect(await listed()).toHaveLength(before);
  });
});

describe('product answers carry the cold mark', () => {
  it('returns cold in the list and in the scan answer', async () => {
    expect((await add('SC-1', { cold: true, barcode: '4006381333931' })).status).toBe(201);
    expect((await add('SC-2', { cold: false, barcode: '2000000000008' })).status).toBe(201);
    const products = await listed();
    expect(products.find((p) => p.code === 'SC-1')?.cold).toBe(true);
    expect(products.find((p) => p.code === 'SC-2')?.cold).toBe(false);

    const scanned = await app.post('/api/products/scan', { barcode: '4006381333931' });
    expect(scanned.status).toBe(200);
    expect(scanned.json.cold).toBe(true);
  });
});

describe('the products page', () => {
  it('shows Cold beside the name of a cold product only, and both marks for a cold product low on stock', async () => {
    expect((await add('PG-1', { name: 'Tofu', cold: true })).status).toBe(201);
    expect((await add('PG-2', { name: 'Rice', cold: false })).status).toBe(201);
    expect((await add('PG-3', { name: 'Yogurt', cold: true, stock: 1, reorderLevel: 5 })).status).toBe(201);
    const text = (await app.get('/products')).text;
    expect(text).toContain('<td class="name">Tofu Cold</td>');
    expect(text).toContain('<td class="name">Rice</td>');
    expect(text).toContain('<td class="name">Yogurt Cold Low stock</td>');
  });
});
