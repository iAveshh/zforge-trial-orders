import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER, WIDGET } from './helpers/fixtures.js';

// Code order (CODE-A first) is the opposite of place order (CODE-B, which has a place, first).
let app: TestApp;
beforeAll(async () => {
  app = await startApp();
  await app.post('/api/products', { ...WIDGET, code: 'CODE-B', name: 'Shelf item', place: 'A-03-2' });
  await app.post('/api/products', { ...WIDGET, code: 'CODE-A', name: 'Loose item' });
});
afterAll(() => app.stop());

describe('order and price-list pages keep the product list in code order', () => {
  it('lists the products of the price-list page in code order', async () => {
    const list = (await app.post('/api/price-lists', { name: 'Code order list' })).json;
    const page = (await app.get(`/price-lists/${list.id}`)).text;
    expect(page.indexOf('CODE-A')).toBeGreaterThan(-1);
    expect(page.indexOf('CODE-A')).toBeLessThan(page.indexOf('CODE-B'));
  });

  it('lists the products of the order page picker in code order', async () => {
    const customer = (await app.post('/api/customers', CUSTOMER)).json;
    const created = await app.form('/orders', { customerId: String(customer.id), note: '', source: 'phone' });
    expect(created.status).toBe(303);
    const page = (await app.get(created.location)).text;
    expect(page.indexOf('>CODE-A ')).toBeGreaterThan(-1);
    expect(page.indexOf('>CODE-A ')).toBeLessThan(page.indexOf('>CODE-B '));
  });

  it('still lists the products of the product list and the API in place order', async () => {
    const codes = (await app.get('/api/products')).json.products.map((product: { code: string }) => product.code);
    expect(codes.indexOf('CODE-B')).toBeLessThan(codes.indexOf('CODE-A'));
  });
});
