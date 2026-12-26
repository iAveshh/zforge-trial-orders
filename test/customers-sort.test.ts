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

const TITLE = '<th><a href="/customers?sort=city">City</a></th>';

async function page(path: string) {
  const response = await app.get(path);
  expect(response.status).toBe(200);
  return response.text;
}

const shownIds = (html: string) =>
  onlyOurs([...html.matchAll(/href="\/customers\/(\d+)"/g)].map((match) => Number(match[1])));

/** The text of the City cell in the row of this customer (matched by its link, never by name). */
function cityCell(html: string, customerId: number): string | undefined {
  const rows = html.match(/<tr>[\s\S]*?<\/tr>/g) ?? [];
  const row = rows.find((tr) => tr.includes(`href="/customers/${customerId}"`));
  return row ? /<td class="name city">([\s\S]*?)<\/td>/.exec(row)?.[1] : undefined;
}

describe('customers page, sort by city', () => {
  it('lists by city ignoring letter case, then by name', async () => {
    expect(shownIds(await page('/customers?sort=city'))).toEqual(idsOf(BY_CITY));
  });

  it('lists by name without a sort', async () => {
    expect(shownIds(await page('/customers'))).toEqual(idsOf(BY_NAME));
  });

  it.each(['sort=', 'sort=name', 'sort=CITY', 'sort=postcode', 'sort=city&sort=city', 'sort=city&sort=name'])(
    'lists by name for %s',
    async (query) => {
      expect(shownIds(await page(`/customers?${query}`))).toEqual(idsOf(BY_NAME));
    },
  );

  it.each(['/customers', '/customers?sort=city'])('links the City title and shows each city on %s', async (path) => {
    const html = await page(path);
    expect(html).toContain(TITLE);
    expect(cityCell(html, ids.Delta!)).toBe('bristol');
    expect(cityCell(html, ids.Charlie!)).toBe('BRISTOL');
    expect(cityCell(html, ids.Adam!)).toBe('Cardiff');
  });

  it('keeps the order and the keys of the API, also with sort=city', async () => {
    const plain = (await app.get('/api/customers')).json.customers as Record<string, unknown>[];
    const sorted = (await app.get('/api/customers?sort=city')).json.customers;
    expect(sorted).toEqual(plain);
    expect(onlyOurs(plain.map((customer) => customer.id as number))).toEqual(idsOf(BY_NAME));
    const keys = ['addressLine1', 'addressLine2', 'city', 'country', 'email', 'id', 'name', 'phone', 'postcode', 'priceListId'];
    for (const customer of plain) expect(Object.keys(customer).sort()).toEqual(keys);
  });

  it('escapes the city', async () => {
    const created = await app.post('/api/customers', { ...CUSTOMER, city: '<b>York</b>', email: 'york@sort.example.com' });
    expect(cityCell(await page('/customers'), created.json.id)).toBe('&lt;b&gt;York&lt;/b&gt;');
  });
});
