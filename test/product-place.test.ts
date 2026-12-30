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
const listed = async () => (await app.get('/api/products')).json.products as { code: string; place: string }[];

describe('adding a product with a storage place', () => {
  it('accepts a place and answers it', async () => {
    const created = await add('PL-1', { place: 'A-03-2' });
    expect(created.status).toBe(201);
    expect(created.json.place).toBe('A-03-2');
  });

  it('stores the empty text when no place is given', async () => {
    const created = await add('PL-2');
    expect(created.status).toBe(201);
    expect(created.json.place).toBe('');
  });

  it('trims the place', async () => {
    const created = await add('PL-3', { place: '  B-7  ' });
    expect(created.status).toBe(201);
    expect(created.json.place).toBe('B-7');
  });

  it('accepts a place of exactly 20 characters', async () => {
    const created = await add('PL-4', { place: '12345678901234567890' });
    expect(created.status).toBe(201);
    expect(created.json.place).toBe('12345678901234567890');
  });

  it('refuses a place of 21 characters with invalid_input and adds nothing', async () => {
    const before = (await listed()).length;
    const response = await add('PL-5', { place: '123456789012345678901' });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
    expect(await listed()).toHaveLength(before);
  });
});

describe('product answers show the storage place', () => {
  it('lists the place of each product and answers it on add and on scan', async () => {
    const created = await add('SH-1', { place: 'C-12', barcode: '4006381333931' });
    expect(created.status).toBe(201);
    expect(created.json.place).toBe('C-12');

    const products = (await app.get('/api/products')).json.products as { code: string; place: string }[];
    expect(products.find((product) => product.code === 'SH-1')?.place).toBe('C-12');
    expect(products.find((product) => product.code === 'PL-2')?.place).toBe('');

    const scanned = await app.post('/api/products/scan', { barcode: '4006381333931' });
    expect(scanned.status).toBe(200);
    expect(scanned.json.place).toBe('C-12');
  });
});
