import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../src/http/errors.js';
import { addPriceList, listPriceLists, readPriceListName } from '../src/price-lists/store.js';
import { createTestDatabase, type TestDatabase } from './helpers/database.js';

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
