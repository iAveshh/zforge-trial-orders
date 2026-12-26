import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listCustomers } from '../src/customers/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

let app: TestApp;
/** Ids of the five customers by name. Created out of name order, so the id order cannot pass for the name order. */
const ids: Record<string, number> = {};

beforeAll(async () => {
  app = await startApp();
  for (const [name, city] of [
    ['Zed', 'Ashford'],
    ['Echo', 'Bristol'],
    ['Adam', 'Cardiff'],
    ['Delta', 'bristol'],
    ['Charlie', 'BRISTOL'],
  ] as const) {
    const email = `${name.toLowerCase()}@sort.example.com`;
    ids[name] = (await app.post('/api/customers', { ...CUSTOMER, name, city, email })).json.id;
  }
});
afterAll(() => app.stop());

const BY_NAME = ['Adam', 'Charlie', 'Delta', 'Echo', 'Zed'];
const BY_CITY = ['Zed', 'Charlie', 'Delta', 'Echo', 'Adam'];

const idsOf = (names: string[]) => names.map((name) => ids[name]!);
/** Only the five customers above, in the order given: a later test may add others. */
const onlyOurs = (listed: number[]) => listed.filter((id) => Object.values(ids).includes(id));

describe('listCustomers', () => {
  it('lists by name without a sort', async () => {
    const listed = await listCustomers(app.db.pool);
    expect(onlyOurs(listed.map((customer) => customer.id))).toEqual(idsOf(BY_NAME));
  });

  it('lists by city ignoring letter case, then by name', async () => {
    const listed = await listCustomers(app.db.pool, 'city');
    expect(onlyOurs(listed.map((customer) => customer.id))).toEqual(idsOf(BY_CITY));
  });
});
