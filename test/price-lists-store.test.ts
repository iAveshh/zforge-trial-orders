import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../src/http/errors.js';
import { addCustomer, listCustomers, readPriceListId, setCustomerPriceList } from '../src/customers/store.js';
import { addProduct } from '../src/products/store.js';
import {
  addPriceList,
  getPriceList,
  listPriceListNames,
  listPriceLists,
  readPrice,
  readPriceListName,
  requirePriceList,
  setPrice,
} from '../src/price-lists/store.js';
import { importPrices, readImportCsv } from '../src/price-lists/import.js';
import { createTestDatabase, type TestDatabase } from './helpers/database.js';
import { CUSTOMER, WIDGET } from './helpers/fixtures.js';

let db: TestDatabase;
beforeAll(async () => {
  db = await createTestDatabase();
});
afterAll(() => db.drop());

/** The error a function throws; fails the test when it returns instead. */
function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error('the function did not throw');
}

async function rejected(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('the promise did not reject');
}

describe('price lists: create and list', () => {
  it('creates a list with no prices', async () => {
    expect(await addPriceList(db.pool, 'Trade')).toEqual({ id: expect.any(Number), name: 'Trade', prices: [] });
  });

  it('refuses a second list with the same name once trimmed', async () => {
    const error = await rejected(addPriceList(db.pool, '  Trade  '));
    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 409, code: 'name_taken' });
    expect(await listPriceLists(db.pool)).toHaveLength(1);
  });

  it('refuses the same name in another case', async () => {
    expect(await rejected(addPriceList(db.pool, 'trade'))).toMatchObject({ status: 409, code: 'name_taken' });
  });

  it('lists the lists oldest first, each with no prices', async () => {
    await addPriceList(db.pool, 'Wholesale');
    const lists = await listPriceLists(db.pool);
    expect(lists.map((list) => list.name)).toEqual(['Trade', 'Wholesale']);
    expect(lists.every((list) => Array.isArray(list.prices) && list.prices.length === 0)).toBe(true);
  });

  it.each([
    ['a blank name', { name: '   ' }],
    ['a name that is not text', { name: 5 }],
    ['a zero byte in the name', { name: 'a\u0000b' }],
    ['a name over 200 characters', { name: 'x'.repeat(201) }],
    ['no name', {}],
  ])('refuses %s', (_label, fields) => {
    expect(thrown(() => readPriceListName(fields))).toMatchObject({ status: 400, code: 'invalid_input' });
  });

  it('trims the name it reads', () => {
    expect(readPriceListName({ name: '  Trade  ' })).toBe('Trade');
  });
});

describe('price lists: prices', () => {
  let listId: number;
  let productId: number;
  beforeAll(async () => {
    listId = (await addPriceList(db.pool, 'Retail')).id;
    productId = (await addProduct(db.pool, WIDGET)).id;
  });

  it('sets the price of a product on a list', async () => {
    const list = await setPrice(db.pool, listId, { productId, priceCents: 590 });
    expect(list).toEqual({ id: listId, name: 'Retail', prices: [{ productId, priceCents: 590 }] });
  });

  it('changes the price when the product is set again, keeping one price', async () => {
    const list = await setPrice(db.pool, listId, { productId, priceCents: 640 });
    expect(list.prices).toEqual([{ productId, priceCents: 640 }]);
  });

  it.each([
    ['above the limit', 10_000_001],
    ['negative', -1],
    ['a fraction', 1.5],
    ['text', '100'],
    ['missing', undefined],
  ])('refuses a price that is %s', (_label, priceCents) => {
    expect(thrown(() => readPrice({ productId, priceCents }))).toMatchObject({ status: 400, code: 'invalid_input' });
  });

  it.each([0, 10_000_000])('accepts the price %i', (priceCents) => {
    expect(readPrice({ productId, priceCents })).toEqual({ productId, priceCents });
  });

  it('refuses a missing product in the fields', () => {
    expect(thrown(() => readPrice({ priceCents: 100 }))).toMatchObject({ status: 400, code: 'invalid_input' });
  });

  it('answers not_found for an unknown product and saves nothing', async () => {
    const error = await rejected(setPrice(db.pool, listId, { productId: 999_999, priceCents: 700 }));
    expect(error).toMatchObject({ status: 404, code: 'not_found' });
    const list = (await listPriceLists(db.pool)).find((item) => item.id === listId);
    expect(list?.prices).toEqual([{ productId, priceCents: 640 }]);
  });

  it('answers not_found for an unknown list', async () => {
    const error = await rejected(setPrice(db.pool, 999_999, { productId, priceCents: 700 }));
    expect(error).toMatchObject({ status: 404, code: 'not_found' });
  });

  it.each([0, -1, 2_147_483_648])('answers not_found for the product id %i before any query', async (badId) => {
    expect(await rejected(setPrice(db.pool, listId, { productId: badId, priceCents: 700 }))).toMatchObject({
      status: 404,
      code: 'not_found',
    });
  });
});

describe('price lists: lookup helpers', () => {
  let listId: number;
  let productId: number;
  beforeAll(async () => {
    listId = (await addPriceList(db.pool, 'Lookup')).id;
    productId = (await addProduct(db.pool, { ...WIDGET, code: 'LOOKUP-1' })).id;
    await setPrice(db.pool, listId, { productId, priceCents: 820 });
  });

  it('gets one list with its prices', async () => {
    expect(await getPriceList(db.pool, listId)).toEqual({
      id: listId,
      name: 'Lookup',
      prices: [{ productId, priceCents: 820 }],
    });
  });

  it.each([999_999, 0, 2_147_483_648])('answers not_found for the list id %i', async (id) => {
    expect(await rejected(getPriceList(db.pool, id))).toMatchObject({ status: 404, code: 'not_found' });
  });

  it('lists the names and ids of every list, oldest first', async () => {
    const names = await listPriceListNames(db.pool);
    const all = (await listPriceLists(db.pool)).map((list) => ({ id: list.id, name: list.name }));
    expect(names).toEqual(all);
    expect(names.some((item) => item.id === listId && item.name === 'Lookup')).toBe(true);
  });
});

describe('customers and price lists', () => {
  let listId: number;
  let customerId: number;
  beforeAll(async () => {
    listId = (await addPriceList(db.pool, 'Contract')).id;
    customerId = (await addCustomer(db.pool, CUSTOMER)).id;
  });

  it('a new customer has no price list', async () => {
    const customer = (await listCustomers(db.pool)).find((item) => item.id === customerId);
    expect(customer?.priceListId).toBeNull();
  });

  it('gives a customer a price list', async () => {
    const customer = await setCustomerPriceList(db.pool, customerId, listId);
    expect(customer.priceListId).toBe(listId);
    expect((await listCustomers(db.pool)).find((item) => item.id === customerId)?.priceListId).toBe(listId);
  });

  it('removes the price list of a customer', async () => {
    expect((await setCustomerPriceList(db.pool, customerId, null)).priceListId).toBeNull();
  });

  it('answers not_found for an unknown customer and changes nothing', async () => {
    expect(await rejected(setCustomerPriceList(db.pool, 999_999, listId))).toMatchObject({
      status: 404,
      code: 'not_found',
      message: 'Customer not found',
    });
  });

  it('answers not_found for an unknown price list and changes nothing', async () => {
    expect(await rejected(setCustomerPriceList(db.pool, customerId, 999_999))).toMatchObject({
      status: 404,
      code: 'not_found',
      message: 'Price list not found',
    });
    expect((await listCustomers(db.pool)).find((item) => item.id === customerId)?.priceListId).toBeNull();
  });

  it('reads the price list id of a request', () => {
    expect(readPriceListId({ priceListId: 1 })).toBe(1);
    expect(readPriceListId({ priceListId: null })).toBeNull();
  });

  it.each([
    ['text', { priceListId: '1' }],
    ['a fraction', { priceListId: 1.5 }],
    ['missing', {}],
  ])('refuses a price list id that is %s', (_label, fields) => {
    expect(thrown(() => readPriceListId(fields))).toMatchObject({ status: 400, code: 'invalid_input' });
  });
});

describe('price list import: store', () => {
  let productA: number;
  let productB: number;
  beforeAll(async () => {
    productA = (await addProduct(db.pool, { ...WIDGET, code: 'IMP-A' })).id;
    productB = (await addProduct(db.pool, { ...WIDGET, code: 'IMP-B' })).id;
  });

  function pricesOf(listId: number) {
    return listPriceLists(db.pool).then((lists) => lists.find((list) => list.id === listId)?.prices);
  }

  it('answers not_found for a list that does not exist, before the file is read', async () => {
    expect(await rejected(requirePriceList(db.pool, 999_999))).toMatchObject({
      status: 404,
      code: 'not_found',
      message: 'Price list not found',
    });
    expect(await rejected(requirePriceList(db.pool, 0))).toMatchObject({ status: 404, code: 'not_found' });
    await expect(requirePriceList(db.pool, (await addPriceList(db.pool, 'Import exists')).id)).resolves.toBeUndefined();
  });

  it('sets every price of the file and returns the count', async () => {
    const listId = (await addPriceList(db.pool, 'Import all')).id;
    expect(await importPrices(db.pool, listId, 'code,price\nIMP-A,5.90\nIMP-B,1\n')).toEqual({ imported: 2 });
    expect(await pricesOf(listId)).toEqual([
      { productId: productA, priceCents: 590 },
      { productId: productB, priceCents: 100 },
    ]);
  });

  it('refuses an unknown code, names its line and saves nothing', async () => {
    const listId = (await addPriceList(db.pool, 'Import unknown')).id;
    const error = await rejected(importPrices(db.pool, listId, 'code,price\nIMP-A,5\nNOPE,1\n'));
    expect(error).toMatchObject({ status: 400, code: 'invalid_input', message: 'Line 3: unknown code' });
    expect(await pricesOf(listId)).toEqual([]);
  });

  it('names the lowest bad line when a parse error comes before an unknown code', async () => {
    const listId = (await addPriceList(db.pool, 'Import lowest')).id;
    const error = await rejected(importPrices(db.pool, listId, 'code,price\nNOPE,1\nIMP-A,x\n'));
    expect(error).toMatchObject({ message: 'Line 2: unknown code' });
  });

  it('keeps the earlier good lines unsaved when the last line is bad, and the old prices', async () => {
    const listId = (await addPriceList(db.pool, 'Import partial')).id;
    await setPrice(db.pool, listId, { productId: productA, priceCents: 700 });
    const error = await rejected(importPrices(db.pool, listId, 'code,price\nIMP-B,5\nIMP-A,abc\n'));
    expect(error).toMatchObject({ status: 400, code: 'invalid_input', message: 'Line 3: wrong price' });
    expect(await pricesOf(listId)).toEqual([{ productId: productA, priceCents: 700 }]);
  });

  it('keeps the price of a product that is not in the file', async () => {
    const listId = (await addPriceList(db.pool, 'Import keep')).id;
    await setPrice(db.pool, listId, { productId: productB, priceCents: 300 });
    await importPrices(db.pool, listId, 'code,price\nIMP-A,4\n');
    expect(await pricesOf(listId)).toEqual([
      { productId: productA, priceCents: 400 },
      { productId: productB, priceCents: 300 },
    ]);
  });

  it('gives zero for a header only and changes no price', async () => {
    const listId = (await addPriceList(db.pool, 'Import header')).id;
    await setPrice(db.pool, listId, { productId: productA, priceCents: 900 });
    expect(await importPrices(db.pool, listId, 'code,price\n')).toEqual({ imported: 0 });
    expect(await pricesOf(listId)).toEqual([{ productId: productA, priceCents: 900 }]);
  });

  it('reports a zero byte in a code by line only, without the code', async () => {
    const listId = (await addPriceList(db.pool, 'Import zero byte')).id;
    const error = await rejected(importPrices(db.pool, listId, 'code,price\nIMP-A,5\nIMP\u0000-B,1\n'));
    expect(error).toMatchObject({ status: 400, message: 'Line 3: a character that is not allowed' });
    expect(await pricesOf(listId)).toEqual([]);
  });

  it('answers not_found for an unknown list and reads nothing into it', async () => {
    expect(await rejected(importPrices(db.pool, 999_999, 'code,price\nIMP-A,5\n'))).toMatchObject({
      status: 404,
      code: 'not_found',
    });
  });

  it('reads the csv of a request as text, not trimmed', () => {
    expect(readImportCsv({ csv: '  code,price\n  ' })).toBe('  code,price\n  ');
  });

  it.each([
    ['a missing csv', {}],
    ['a csv that is not text', { csv: 5 }],
    ['an array', { csv: ['code,price'] }],
  ])('refuses %s', (_label, fields) => {
    expect(thrown(() => readImportCsv(fields))).toMatchObject({
      status: 400,
      code: 'invalid_input',
      message: 'CSV must be text',
    });
  });

  it('accepts 100,000 characters and refuses one more', () => {
    const head = 'code,price\n';
    expect(readImportCsv({ csv: head + 'x'.repeat(100_000 - head.length) })).toHaveLength(100_000);
    expect(thrown(() => readImportCsv({ csv: 'x'.repeat(100_001) }))).toMatchObject({
      status: 400,
      message: 'CSV is too long (at most 100000 characters)',
    });
  });
});
