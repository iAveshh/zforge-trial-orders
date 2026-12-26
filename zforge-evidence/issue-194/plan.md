# Plan: phone number for customers (issue-194)

Spec: `zforge-evidence/issue-194/spec.md`. Tier: medium.

**Approach.** A migration adds `customers.phone` as `text NOT NULL DEFAULT ''`. The customer store reads, selects and inserts it, so the API and the CSV import path follow. The `/customers` page gets an input and a column. No new dependency. `src/customers/import.ts`, `src/customers/routes.ts` handlers, the order, invoice and return pages and the invoice service need no change (the CSV header stays; a row without `phone` reads as `""`). Those pages get the customer from `findCustomer` but print only named fields (`customerLines` in `src/invoices/store.ts`; country and postcode for the order's zone), so the phone does not reach them. Keep it that way.

**Commands.** Only `bash scripts/test.sh` (type check, vitest, invoice service tests; stops at the first failure) and `npm run build`. The database variables are already set in the environment; start nothing.

**Criteria to tasks.** 1: T2. 2: T2. 3: T2. 4: T3. 5: T3. 6: T1 (existing row reads `''`), T2 (API), T3 (empty cell). 7: T2.

## Task 1: migration

Files: create `test/customer-phone-migration.test.ts`, create `db/migrations/023_customer_phone.sql`. If `main` has taken number 023 by build time, use the next free number N and change all of these together: the SQL file name, the `describe` title, the expected file name `['023_customer_phone.sql']`, and both `copyUpTo` arguments (to N-1, then N).

1. Failing test:

```ts
import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, MIGRATIONS, type TestDatabase } from './helpers/database.js';

// Folders for the migration runs live in zforge-work/, which is not committed.
const WORK = fileURLToPath(new URL('../zforge-work/', import.meta.url));

let db: TestDatabase;
let folder: string;

beforeEach(async () => {
  db = await createEmptyDatabase();
  folder = join(WORK, `migration-test-${randomBytes(6).toString('hex')}`);
  mkdirSync(folder, { recursive: true });
});

afterEach(async () => {
  await db.drop();
  rmSync(folder, { recursive: true, force: true });
});

/** Copies the migrations of db/migrations whose number is at most `last` into the test folder. */
function copyUpTo(last: number): void {
  for (const name of readdirSync(MIGRATIONS)) {
    if (Number(name.slice(0, 3)) <= last) copyFileSync(join(MIGRATIONS, name), join(folder, name));
  }
}

const insertWithoutPhone = (name: string) =>
  db.pool.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
     VALUES ($1, 'ada@example.test', '1 Street', '', 'Town', 'T1 1AA', 'GB')`,
    [name],
  );

describe('migration 023 customer_phone', () => {
  it('gives existing customers, and inserts that do not name it, an empty phone', async () => {
    copyUpTo(22);
    await migrate(db.pool, folder);
    await insertWithoutPhone('Before');

    copyUpTo(23);
    expect(await migrate(db.pool, folder)).toEqual(['023_customer_phone.sql']);
    await insertWithoutPhone('After');

    const rows = (await db.pool.query('SELECT name, phone FROM customers ORDER BY id')).rows;
    expect(rows).toEqual([
      { name: 'Before', phone: '' },
      { name: 'After', phone: '' },
    ]);
    await expect(db.pool.query('UPDATE customers SET phone = NULL')).rejects.toThrow();
  });
});
```

2. `bash scripts/test.sh`: fails in the new test (`migrate` returns `[]`, not `023_customer_phone.sql`).
3. Implement `db/migrations/023_customer_phone.sql`:

```sql
-- The phone number of a customer. The empty text means there is none.
ALTER TABLE customers ADD COLUMN phone text NOT NULL DEFAULT '';
```

4. `bash scripts/test.sh`: passes. `npm run build`: passes.
5. Commit: `Add a phone column to customers (#194)`

## Task 2: read, store and return the phone

Files: create `test/customer-phone.test.ts`; modify `src/customers/store.ts`, `src/seed.ts`, `test/helpers/fixtures.ts`, `test/customers-last-order.test.ts`, `docs/api.md`.

1. Failing tests, `test/customer-phone.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { importCustomers, readCustomerCsv } from '../src/customers/import.js';
import { listCustomers } from '../src/customers/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

async function listed(): Promise<{ id: number; name: string; phone: string }[]> {
  return (await app.get('/api/customers')).json.customers;
}
const phoneOf = async (id: number) => (await listed()).find((customer) => customer.id === id)?.phone;
const add = (change: Record<string, unknown>) => app.post('/api/customers', { ...CUSTOMER, ...change });

describe('the phone of a customer in the API', () => {
  it.each(['1', '+44 (0)1632 960123', 'ask for Sam', 'x'.repeat(40)])('stores and returns %j', async (phone) => {
    const answer = await add({ phone });
    expect(answer.status).toBe(201);
    expect(answer.json.phone).toBe(phone);
    expect(await phoneOf(answer.json.id)).toBe(phone);
  });

  it('trims the value before counting it', async () => {
    const answer = await add({ phone: `  ${'x'.repeat(40)}  ` });
    expect(answer.status).toBe(201);
    expect(answer.json.phone).toBe('x'.repeat(40));
  });

  it.each([undefined, null, '', '   '])('answers an empty phone for %j', async (phone) => {
    const answer = await add({ phone });
    expect(answer.status).toBe(201);
    expect(answer.json.phone).toBe('');
    expect(await phoneOf(answer.json.id)).toBe('');
  });

  it.each(['x'.repeat(41), 5, 'a\u0000b'])('refuses %j and adds no customer', async (phone) => {
    const before = (await listed()).length;
    const answer = await add({ phone });
    expect(answer.status).toBe(400);
    expect(answer.json.error.code).toBe('invalid_input');
    expect(await listed()).toHaveLength(before);
  });

  it('gives a customer stored without one an empty phone', async () => {
    const result = await app.db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Old', 'old@example.test', '1 Street', '', 'Town', 'T1 1AA', 'GB') RETURNING id`,
    );
    expect(await phoneOf(result.rows[0].id)).toBe('');
  });

  it('carries the phone in the answer of the price-list call', async () => {
    const customer = (await add({ phone: '01632 960123' })).json;
    const answer = await app.post(`/api/customers/${customer.id}/price-list`, { priceListId: null });
    expect(answer.json.phone).toBe('01632 960123');
  });
});

describe('the CSV import', () => {
  it('still takes its header and adds customers without a phone', async () => {
    const csv = 'name,email,addressLine1,addressLine2,city,postcode,country\nImported,imported@example.com,1 Road,,Town,T1,Land\n';
    const result = await importCustomers(app.db.pool, readCustomerCsv(Buffer.from(csv)));
    expect(result).toEqual({ added: 1, skipped: [] });
    const imported = (await listCustomers(app.db.pool)).find((customer) => customer.name === 'Imported');
    expect(imported?.phone).toBe('');
  });
});
```

Also in `test/customers-last-order.test.ts` add `'phone'` to `keys`, keeping them sorted:

```ts
const keys = ['addressLine1', 'addressLine2', 'city', 'country', 'email', 'id', 'name', 'phone', 'postcode', 'priceListId'];
```

2. `bash scripts/test.sh`: fails in the type check (`Property 'phone' does not exist` on `Customer`).
3. Implement.
   - `src/customers/store.ts`: add `phone: string;` to `NewCustomer` after `email`. Make `COLUMNS`:

```ts
const COLUMNS = `id, name, email, phone, address_line1 AS "addressLine1", address_line2 AS "addressLine2",
  city, postcode, country, price_list_id AS "priceListId"`;
```

   In `readCustomer`, after `email,`:

```ts
    phone: readText(fields, 'phone', 'Phone', { max: 40, optional: true }),
```

   In `addCustomer`:

```ts
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country, phone)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
```

   and add `customer.phone,` after `customer.country,` in the values.
   - `src/seed.ts`: in the object of `customer()` add `phone: '',` after `email,`.
   - `test/helpers/fixtures.ts`: add `phone: '',` to `CUSTOMER` after `email`.
   - `docs/api.md`, section Customers: replace "`addressLine2` is optional." with "`addressLine2` and `phone` are optional. `phone` is at most 40 characters after trimming, its content is not checked, and a customer without one has `""`." In the JSON example add `"phone": "01632 960123",` after the `email` line.
4. `bash scripts/test.sh`: passes. `npm run build`: passes.
5. Commit: `Take and return the phone of a customer (#194)`

## Task 3: the customers page

Files: modify `test/customer-phone.test.ts`, `test/customer-page.test.ts`, `src/customers/routes.ts`.

1. Failing tests. Append to `test/customer-phone.test.ts`:

```ts
/** The Phone cell in the row of this customer (matched by its link, never by name). */
async function phoneCell(customerId: number): Promise<string> {
  const rows = (await app.get('/customers')).text.match(/<tr>[\s\S]*?<\/tr>/g) ?? [];
  const row = rows.find((tr) => tr.includes(`href="/customers/${customerId}"`));
  const cell = row ? /<td class="phone">([\s\S]*?)<\/td>/.exec(row) : null;
  if (!cell) throw new Error(`no Phone cell in the row of customer ${customerId}`);
  return cell[1]!;
}

const { phone: _none, ...FORM } = CUSTOMER;
const byName = async (name: string) => (await listed()).find((customer) => customer.name === name);

describe('the phone of a customer on the customers page', () => {
  it('has an optional Phone input after Email', async () => {
    const page = (await app.get('/customers')).text;
    expect(page).toMatch(/name="email"[^\n]*\n\s*<label>Phone <input name="phone" maxlength="40" \/><\/label>/);
  });

  it('stores a number given in the form and shows it', async () => {
    const answer = await app.form('/customers', { ...FORM, name: 'Form Number', phone: ' 01632 960123 ' });
    expect(answer.status).toBe(303);
    const customer = (await byName('Form Number'))!;
    expect(customer.phone).toBe('01632 960123');
    expect(await phoneCell(customer.id)).toBe('01632 960123');
  });

  it.each<[string, Record<string, string>]>([
    ['Form Empty', { phone: '' }],
    ['Form Missing', {}],
  ])('stores no phone and shows an empty cell: %s', async (name, fields) => {
    expect((await app.form('/customers', { ...FORM, ...fields, name })).status).toBe(303);
    const customer = (await byName(name))!;
    expect(customer.phone).toBe('');
    expect(await phoneCell(customer.id)).toBe('');
  });

  it('refuses a number of 41 characters and adds no customer', async () => {
    const answer = await app.form('/customers', { ...FORM, name: 'Form Long', phone: 'x'.repeat(41) });
    expect(answer.status).toBe(400);
    expect(answer.text).toContain('Phone is too long (at most 40 characters)');
    expect(await byName('Form Long')).toBeUndefined();
  });

  it('shows markup in the number as text', async () => {
    const customer = (await add({ phone: '<b>1</b>' })).json;
    expect(await phoneCell(customer.id)).toBe('&lt;b&gt;1&lt;/b&gt;');
  });

  it('shows an empty cell for a customer stored without a phone', async () => {
    const result = await app.db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Older', 'older@example.test', '1 Street', '', 'Town', 'T1 1AA', 'GB') RETURNING id`,
    );
    expect(await phoneCell(result.rows[0].id)).toBe('');
  });
});
```

In `test/customer-page.test.ts`, rename the header test to "shows the header cells Name, Short, Email, Phone, Address, Last order in that order" and expect:

```ts
expect(headers).toEqual(['Name', 'Short', 'Email', 'Phone', 'Address', 'Last order']);
```

2. `bash scripts/test.sh`: fails in vitest (no Phone input, header or cell).
3. Implement in `customersPage` of `src/customers/routes.ts`:
   - after `<th>Email</th>`: `<th>Phone</th>`
   - after `<td>${customer.email}</td>`: `<td class="phone">${customer.phone}</td>` (the `html` tag escapes it)
   - after the Email label of the add form: `<label>Phone <input name="phone" maxlength="40" /></label>`

   The handlers stay as they are: `POST /customers` already goes through `readCustomer`.
4. `bash scripts/test.sh`: passes. `npm run build`: passes.
5. Commit: `Show and enter the phone on the customers page (#194)`
