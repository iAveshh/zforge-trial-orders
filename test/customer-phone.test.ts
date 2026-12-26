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
