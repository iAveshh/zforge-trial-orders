# Plan: sort customers by city (issue-195, #195)

Spec: `zforge-evidence/issue-195/spec.md`. Risk tier: medium.

Commands (the only ones used): `bash scripts/test.sh` (whole suite; database variables come from the environment) and `npm run build`.

No migration, no new dependency, no change to the API, `src/seed.ts` or `src/orders/**`.

## Task 1: the store can list customers by city

Covers acceptance criteria 1, 2 and 4 at the query.

Files: create `test/customers-sort.test.ts`, edit `src/customers/store.ts`.

1. Failing test first. Create `test/customers-sort.test.ts`:

```ts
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
```

2. Run `bash scripts/test.sh`. Expected: it fails at its first step, the type check (which includes `test/`), with "Expected 1 arguments, but got 2" on `listCustomers(app.db.pool, 'city')`. The tests do not run yet.
3. Implement in `src/customers/store.ts`, replacing `listCustomers`:

```ts
export type CustomerSort = 'name' | 'city';

/** Fixed ORDER BY texts: nothing of a request ever becomes part of the SQL. */
const ORDER_BY: Record<CustomerSort, string> = {
  name: 'name, id',
  city: 'lower(city), name, id',
};

export async function listCustomers(pool: pg.Pool, sort: CustomerSort = 'name'): Promise<Customer[]> {
  return (await pool.query(`SELECT ${COLUMNS} FROM customers ORDER BY ${ORDER_BY[sort]}`)).rows;
}
```

4. Run `bash scripts/test.sh`. Expected: passes. Run `npm run build`. Expected: passes.
5. Commit: `feat: list customers by city in the store (#195)`

## Task 2: City column and `?sort=city` on the customers page

Covers acceptance criteria 1 to 6.

Files: edit `test/customers-sort.test.ts`, `test/customer-page.test.ts`, `src/customers/routes.ts`.

1. Failing tests first. Append to `test/customers-sort.test.ts`:

```ts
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
    const keys = ['addressLine1', 'addressLine2', 'city', 'country', 'email', 'id', 'name', 'postcode', 'priceListId'];
    for (const customer of plain) expect(Object.keys(customer).sort()).toEqual(keys);
  });

  it('escapes the city', async () => {
    const created = await app.post('/api/customers', { ...CUSTOMER, city: '<b>York</b>', email: 'york@sort.example.com' });
    expect(cityCell(await page('/customers'), created.json.id)).toBe('&lt;b&gt;York&lt;/b&gt;');
  });
});
```

2. In `test/customer-page.test.ts`, replace the header test so it also reads a linked title:

```ts
  it('shows the header cells Name, Short, Email, Address, City, Last order in that order', async () => {
    const response = await app.get('/customers');
    const headers = [...response.text.matchAll(/<th>([\s\S]*?)<\/th>/g)].map((match) => match[1]!.replace(/<[^>]*>/g, ''));
    expect(headers).toEqual(['Name', 'Short', 'Email', 'Address', 'City', 'Last order']);
  });
```

3. Run `bash scripts/test.sh`. Expected failures: the header test, the `?sort=city` order test, both "links the City title" cases and "escapes the city". The name order and API tests pass (they guard today's behaviour).
4. Implement in `src/customers/routes.ts`:
   - Add `type CustomerSort` to the import from `./store.js`.
   - Above `customersPage`:

```ts
/** The sort of the list from the query string. One value `city` only; anything else means name. */
function parseCustomerSort(query: URLSearchParams): CustomerSort {
  const values = query.getAll('sort');
  return values.length === 1 && values[0] === 'city' ? 'city' : 'name';
}
```

   - In the table head, between `<th>Address</th>` and `<th>Last order</th>`:

```ts
              <th><a href="/customers?sort=city">City</a></th>
```

   - In the row, directly after the Address cell (`name` keeps the wrapping of long values, `city` marks the cell):

```ts
                <td class="name city">${customer.city}</td>
```

   - Replace the handler of `GET /customers`:

```ts
    handle: async ({ pool, query }) => {
      const [customers, lastOrders] = await Promise.all([
        listCustomers(pool, parseCustomerSort(query)),
        newestOrderByCustomer(pool),
      ]);
      return { page: customersPage(customers, lastOrders) };
    },
```

   The `GET /api/customers` handler stays as it is.
5. Run `bash scripts/test.sh`. Expected: passes, including `test/customers-last-order.test.ts`. Run `npm run build`. Expected: passes.
6. Commit: `feat: sort the customers page by city (#195)`

## Acceptance criteria to tasks

| Criterion | Tasks |
| --- | --- |
| 1 city A to Z, ignoring case | 1, 2 |
| 2 same city by name | 1, 2 |
| 3 City column, linked title, city per row | 2 |
| 4 name order without `sort` | 1, 2 |
| 5 empty, unknown, repeated `sort` | 2 |
| 6 API unchanged | 2 |
