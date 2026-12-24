import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAX_ID } from '../src/http/input.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER, WIDGET } from './helpers/fixtures.js';

let app: TestApp;
let productId: number;
let customerId: number;
beforeAll(async () => {
  app = await startApp();
  productId = (await app.post('/api/products', WIDGET)).json.id;
  customerId = (await app.post('/api/customers', CUSTOMER)).json.id;
});
afterAll(() => app.stop());

async function createList(name: string) {
  return (await app.post('/api/price-lists', { name })).json;
}

describe('price list calls', () => {
  it('creates a list with no prices', async () => {
    const response = await app.post('/api/price-lists', { name: 'Trade' });
    expect(response.status).toBe(201);
    expect(response.json).toEqual({ id: expect.any(Number), name: 'Trade', prices: [] });
  });

  it('lists the lists', async () => {
    const created = (await app.get('/api/price-lists')).json.priceLists.find(
      (list: { name: string }) => list.name === 'Trade',
    );
    expect(created).toEqual({ id: expect.any(Number), name: 'Trade', prices: [] });
  });

  it('sets the price of a product, and changes it when set again', async () => {
    const list = await createList('Set Prices');
    const first = await app.post(`/api/price-lists/${list.id}/prices`, { productId, priceCents: 590 });
    expect(first.status).toBe(200);
    expect(first.json).toEqual({ id: list.id, name: 'Set Prices', prices: [{ productId, priceCents: 590 }] });
    const second = await app.post(`/api/price-lists/${list.id}/prices`, { productId, priceCents: 640 });
    expect(second.json.prices).toEqual([{ productId, priceCents: 640 }]);
    const listed = (await app.get('/api/price-lists')).json.priceLists.find((item: { id: number }) => item.id === list.id);
    expect(listed.prices).toEqual([{ productId, priceCents: 640 }]);
  });

  it('gives a customer a price list and removes it again', async () => {
    const list = await createList('Customer List');
    const given = await app.post(`/api/customers/${customerId}/price-list`, { priceListId: list.id });
    expect(given.status).toBe(200);
    expect(given.json).toMatchObject({ id: customerId, priceListId: list.id });
    const removed = await app.post(`/api/customers/${customerId}/price-list`, { priceListId: null });
    expect(removed.json.priceListId).toBeNull();
  });

  it('shows priceListId on customers, null for a new customer', async () => {
    const created = await app.post('/api/customers', { ...CUSTOMER, email: 'new@harbour.example.com' });
    expect(created.json.priceListId).toBeNull();
    const listed = (await app.get('/api/customers')).json.customers.find((item: { id: number }) => item.id === created.json.id);
    expect(listed.priceListId).toBeNull();
  });

  it.each([
    ['a missing name', {}],
    ['a name that is not text', { name: 5 }],
    ['a blank name', { name: '   ' }],
    ['a zero byte in the name', { name: 'a\u0000b' }],
    ['a name over 200 characters', { name: 'x'.repeat(201) }],
  ])('refuses %s', async (_label, body) => {
    const before = (await app.get('/api/price-lists')).json.priceLists.length;
    const response = await app.post('/api/price-lists', body);
    expect(response.status).toBe(400);
    expect(response.json.error).toEqual({ code: 'invalid_input', message: expect.any(String) });
    expect((await app.get('/api/price-lists')).json.priceLists).toHaveLength(before);
  });

  it('refuses a name that is taken, ignoring case and spaces, and leaves the list as it was', async () => {
    const original = await createList('Taken Name');
    const response = await app.post('/api/price-lists', { name: ' taken name ' });
    expect(response.status).toBe(409);
    expect(response.json.error).toEqual({ code: 'name_taken', message: 'Another price list already has the name.' });
    const listed = (await app.get('/api/price-lists')).json.priceLists.find((item: { id: number }) => item.id === original.id);
    expect(listed).toEqual(original);
  });

  it.each([
    ['a fraction', 1.5],
    ['a negative price', -1],
    ['a price above the limit', 10_000_001],
    ['a price as text', '100'],
    ['a missing price', undefined],
  ])('refuses %s', async (_label, priceCents) => {
    const list = await createList(`Bad Price ${String(priceCents)}`);
    const response = await app.post(`/api/price-lists/${list.id}/prices`, { productId, priceCents });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
    const listed = (await app.get('/api/price-lists')).json.priceLists.find((item: { id: number }) => item.id === list.id);
    expect(listed.prices).toEqual([]);
  });

  it('answers not_found for an unknown list, product or customer', async () => {
    const list = await createList('Unknown Targets');
    const unknownList = await app.post(`/api/price-lists/999999/prices`, { productId, priceCents: 100 });
    expect(unknownList.status).toBe(404);
    expect(unknownList.json.error.code).toBe('not_found');
    const unknownProduct = await app.post(`/api/price-lists/${list.id}/prices`, { productId: 999999, priceCents: 100 });
    expect(unknownProduct.status).toBe(404);
    expect(unknownProduct.json.error.code).toBe('not_found');
    const unknownCustomer = await app.post('/api/customers/999999/price-list', { priceListId: list.id });
    expect(unknownCustomer.status).toBe(404);
    expect(unknownCustomer.json.error.code).toBe('not_found');
    const unknownPriceList = await app.post(`/api/customers/${customerId}/price-list`, { priceListId: 999999 });
    expect(unknownPriceList.status).toBe(404);
    expect(unknownPriceList.json.error.code).toBe('not_found');
  });

  it('refuses a price list id that is not a whole number', async () => {
    const response = await app.post(`/api/customers/${customerId}/price-list`, { priceListId: 1.5 });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
  });

  it.each([0, -1, 2_147_483_648])('answers not_found for the id %i in a body', async (badId) => {
    const prices = await app.post(`/api/price-lists/${(await createList(`Id ${badId}`)).id}/prices`, {
      productId: badId,
      priceCents: 100,
    });
    expect(prices.status).toBe(404);
    const customer = await app.post(`/api/customers/${customerId}/price-list`, { priceListId: badId });
    expect(customer.status).toBe(404);
  });

  it(`answers not_found for an id above ${MAX_ID} in the path`, async () => {
    const response = await app.post(`/api/price-lists/${MAX_ID + 1}/prices`, { productId, priceCents: 100 });
    expect(response.status).toBe(404);
    expect(response.json.error.code).toBe('not_found');
  });

  it('answers 404 for a wrong method on the prices path', async () => {
    const response = await app.get('/api/price-lists/1/prices');
    expect(response.status).toBe(404);
  });

  it('refuses a change from another site', async () => {
    const response = await fetch(`${app.base}/api/price-lists`, {
      method: 'POST',
      headers: { origin: 'https://elsewhere.example.com', 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Foreign' }),
    });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('foreign_origin');
  });

  it('refuses a body over 100 kB', async () => {
    const response = await app.post('/api/price-lists', { name: 'x'.repeat(101 * 1024) });
    expect(response.status).toBe(413);
    expect(response.json.error.code).toBe('too_large');
  });

  it('refuses a body that is not JSON', async () => {
    const response = await app.post('/api/price-lists', '{');
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
  });
});
