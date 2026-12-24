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

describe('price list import calls', () => {
  let boltId: number;
  let commaBoltId: number;
  let quoteBoltId: number;
  beforeAll(async () => {
    boltId = (await app.post('/api/products', { ...WIDGET, code: 'BOLT-M6' })).json.id;
    commaBoltId = (await app.post('/api/products', { ...WIDGET, code: 'BOLT,M6' })).json.id;
    quoteBoltId = (await app.post('/api/products', { ...WIDGET, code: 'BOLT"M6' })).json.id;
  });

  async function listed(listId: number) {
    return (await app.get('/api/price-lists')).json.priceLists.find((item: { id: number }) => item.id === listId);
  }

  it('sets the price of a product from the file and answers the count', async () => {
    const list = await createList('Import Sets');
    const response = await app.post(`/api/price-lists/${list.id}/import`, { csv: 'code,price\nBOLT-M6,5.90\n' });
    expect(response.status).toBe(200);
    expect(response.json).toEqual({ imported: 1 });
    expect((await listed(list.id)).prices).toEqual([{ productId: boltId, priceCents: 590 }]);
  });

  it('refuses an unknown code on line 3, names the line and saves nothing', async () => {
    const list = await createList('Import Unknown Code');
    const response = await app.post(`/api/price-lists/${list.id}/import`, {
      csv: 'code,price\nBOLT-M6,5\nNOPE-1,1\n',
    });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
    expect(response.json.error.message).toMatch(/^Line 3: /);
    expect((await listed(list.id)).prices).toEqual([]);
  });

  it('keeps the price of a product that is not in the file', async () => {
    const list = await createList('Import Keeps');
    await app.post(`/api/price-lists/${list.id}/prices`, { productId, priceCents: 777 });
    await app.post(`/api/price-lists/${list.id}/import`, { csv: 'code,price\nBOLT-M6,2\n' });
    expect((await listed(list.id)).prices).toEqual([
      { productId: boltId, priceCents: 200 },
      { productId, priceCents: 777 },
    ].sort((a, b) => a.productId - b.productId));
  });

  it.each([
    ['a bad header', 'code,cost\nBOLT-M6,5.90\n', 1],
    ['a wrong field count', 'code,price\nBOLT-M6,5,9\n', 2],
    ['an unclosed quote', 'code,price\n"BOLT-M6,5\n', 2],
    ['an empty line', 'code,price\nBOLT-M6,5\n\n', 3],
    ['a duplicate code', 'code,price\nBOLT-M6,5\nBOLT-M6,6\n', 3],
  ])('refuses %s with its line number and saves nothing', async (_label, csv, line) => {
    const list = await createList(`Import Bad ${line} ${csv.length}`);
    const response = await app.post(`/api/price-lists/${list.id}/import`, { csv });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
    expect(response.json.error.message).toMatch(new RegExp(`^Line ${line}: `));
    expect((await listed(list.id)).prices).toEqual([]);
  });

  it('answers not_found for an unknown list before reading the file', async () => {
    const response = await app.post('/api/price-lists/999999/import', { csv: 'code,price\nBOLT-M6,5\n' });
    expect(response.status).toBe(404);
    expect(response.json.error.code).toBe('not_found');
  });

  it.each([
    ['no csv', {}],
    ['a csv that is not text', { csv: 5 }],
  ])('refuses %s with invalid_input', async (_label, body) => {
    const list = await createList(`Import No Csv ${_label}`);
    const response = await app.post(`/api/price-lists/${list.id}/import`, body);
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
  });

  it('reads a quoted code with a comma in it', async () => {
    const list = await createList('Import Comma Code');
    const response = await app.post(`/api/price-lists/${list.id}/import`, { csv: 'code,price\n"BOLT,M6",5.90\n' });
    expect(response.json).toEqual({ imported: 1 });
    expect((await listed(list.id)).prices).toEqual([{ productId: commaBoltId, priceCents: 590 }]);
  });

  it('reads a doubled quote inside a quoted code as one quote', async () => {
    const list = await createList('Import Quote Code');
    const response = await app.post(`/api/price-lists/${list.id}/import`, { csv: 'code,price\n"BOLT""M6",1\n' });
    expect(response.json).toEqual({ imported: 1 });
    expect((await listed(list.id)).prices).toEqual([{ productId: quoteBoltId, priceCents: 100 }]);
  });

  it('answers 200 and changes no price for a header only', async () => {
    const list = await createList('Import Header Only');
    await app.post(`/api/price-lists/${list.id}/prices`, { productId, priceCents: 555 });
    const response = await app.post(`/api/price-lists/${list.id}/import`, { csv: 'code,price\n' });
    expect(response.status).toBe(200);
    expect(response.json).toEqual({ imported: 0 });
    expect((await listed(list.id)).prices).toEqual([{ productId, priceCents: 555 }]);
  });

  it('refuses a body over 100 kB with too_large', async () => {
    const list = await createList('Import Too Large');
    const response = await app.post(`/api/price-lists/${list.id}/import`, { csv: 'x'.repeat(101 * 1024) });
    expect(response.status).toBe(413);
    expect(response.json.error.code).toBe('too_large');
  });

  it('refuses a change from another site with foreign_origin', async () => {
    const list = await createList('Import Foreign');
    const response = await fetch(`${app.base}/api/price-lists/${list.id}/import`, {
      method: 'POST',
      headers: { origin: 'https://elsewhere.example.com', 'content-type': 'application/json' },
      body: JSON.stringify({ csv: 'code,price\nBOLT-M6,5\n' }),
    });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('foreign_origin');
  });

  it(`answers not_found for an id above ${MAX_ID} in the path`, async () => {
    const response = await app.post(`/api/price-lists/${MAX_ID + 1}/import`, { csv: 'code,price\n' });
    expect(response.status).toBe(404);
    expect(response.json.error.code).toBe('not_found');
  });
});
