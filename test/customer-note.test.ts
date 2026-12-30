import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { importCustomers, readCustomerCsv } from '../src/customers/import.js';
import { routeList } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

const newCustomer = async (change: Partial<typeof CUSTOMER> = {}) =>
  (await app.post('/api/customers', { ...CUSTOMER, ...change })).json;

/** The note as stored in the database: the test reads the row itself, not the page. */
async function storedNote(customerId: number): Promise<string> {
  const result = await app.db.pool.query('SELECT note FROM customers WHERE id = $1', [customerId]);
  return result.rows[0].note;
}

describe('the note on the customer page', () => {
  it('shows a Note heading and a form that posts to the note route', async () => {
    const customer = await newCustomer({ name: 'Note Form Ltd', email: 'note.form@example.com' });
    const response = await app.get(`/customers/${customer.id}`);
    expect(response.status).toBe(200);
    expect(response.text).toContain('<h2>Note</h2>');
    expect(response.text).toContain(`action="/customers/${customer.id}/note"`);
    expect(response.text).toContain('<input name="note" maxlength="500"');
  });

  it('shows No note for a customer without a note', async () => {
    const customer = await newCustomer({ name: 'Blank Note Ltd', email: 'blank.note@example.com' });
    const response = await app.get(`/customers/${customer.id}`);
    expect(response.text).toContain('No note');
  });

  it('saves the trimmed note, redirects to the customer and shows it', async () => {
    const customer = await newCustomer({ name: 'Trim Note Ltd', email: 'trim.note@example.com' });
    const marker = 'Call before delivery 225';
    const answer = await app.form(`/customers/${customer.id}/note`, { note: `  ${marker}  ` });
    expect(answer.status).toBe(303);
    expect(answer.location).toBe(`/customers/${customer.id}`);
    expect(await storedNote(customer.id)).toBe(marker);
    const page = await app.get(`/customers/${customer.id}`);
    expect(page.text).toContain(`value="${marker}"`);
    expect(page.text).not.toContain('No note');
  });

  it('saves a note of exactly 500 characters', async () => {
    const customer = await newCustomer({ name: 'Long Note Ltd', email: 'long.note@example.com' });
    const note = 'n'.repeat(500);
    expect((await app.form(`/customers/${customer.id}/note`, { note })).status).toBe(303);
    expect(await storedNote(customer.id)).toBe(note);
  });

  it('refuses a note of 501 characters, says so, and keeps the stored note', async () => {
    const customer = await newCustomer({ name: 'Too Long Note Ltd', email: 'too.long.note@example.com' });
    const marker = 'Keep this note 225';
    await app.form(`/customers/${customer.id}/note`, { note: marker });
    const answer = await app.form(`/customers/${customer.id}/note`, { note: 'x'.repeat(501) });
    expect(answer.status).toBe(400);
    expect(answer.text).toContain('Note is too long (at most 500 characters)');
    expect(await storedNote(customer.id)).toBe(marker);
  });

  it.each([['spaces only', '   '], ['empty', '']])('removes the note when the value is %s', async (_label, note) => {
    const customer = await newCustomer({ name: `Clear ${_label} Ltd`, email: `clear.${_label.replace(' ', '.')}@example.com` });
    await app.form(`/customers/${customer.id}/note`, { note: 'Remove me 225' });
    expect((await app.form(`/customers/${customer.id}/note`, { note })).status).toBe(303);
    expect(await storedNote(customer.id)).toBe('');
    expect((await app.get(`/customers/${customer.id}`)).text).toContain('No note');
  });

  it('shows markup in the note as text', async () => {
    const customer = await newCustomer({ name: 'Markup Note Ltd', email: 'markup.note@example.com' });
    await app.form(`/customers/${customer.id}/note`, { note: '<b>x</b>' });
    const page = await app.get(`/customers/${customer.id}`);
    expect(page.text).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(page.text).not.toContain('<b>x</b>');
  });

  it('answers 404 for a customer that does not exist, and saves nothing', async () => {
    const answer = await app.form('/customers/999999/note', { note: 'Ghost note 225' });
    expect(answer.status).toBe(404);
    expect(answer.text).toContain('Not found');
    const result = await app.db.pool.query("SELECT count(*)::int AS n FROM customers WHERE note = 'Ghost note 225'");
    expect(result.rows[0].n).toBe(0);
  });
});

describe('the customer note stays out of lists, answers, exports and the import', () => {
  const MARKER = 'Holder note 225';
  let holderId: number;

  beforeAll(async () => {
    const holder = (await app.post('/api/customers', { ...CUSTOMER, name: 'Note Holder', email: 'note.holder@example.com' }))
      .json;
    holderId = holder.id;
    expect((await app.form(`/customers/${holderId}/note`, { note: MARKER })).status).toBe(303);
  });

  it('shows the note on the customer page and in no other GET answer', async () => {
    const failures: string[] = [];
    for (const route of routeList()) {
      if (route.method !== 'GET') continue;
      const path = route.path.replace(/:\w+/g, String(holderId));
      const answer = await app.get(path);
      const shows = answer.text.includes(MARKER);
      if (route.path === '/customers/:id') {
        if (!shows) failures.push(`GET ${path} does not show the note`);
      } else if (shows) {
        failures.push(`GET ${path} shows the note`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('leaves the note out of the customer answers of add and price list', async () => {
    const added = await app.post('/api/customers', { ...CUSTOMER, name: 'Plain Add', email: 'plain.add@example.com' });
    expect(added.status).toBe(201);
    expect(JSON.stringify(added.json)).not.toContain(MARKER);
    const priced = await app.post(`/api/customers/${holderId}/price-list`, { priceListId: null });
    expect(priced.status).toBe(200);
    expect(JSON.stringify(priced.json)).not.toContain(MARKER);
  });

  it('gives the customers of the JSON list no note key', async () => {
    const customers = (await app.get('/api/customers')).json.customers as Record<string, unknown>[];
    expect(customers.length).toBeGreaterThan(0);
    for (const customer of customers) expect(customer).not.toHaveProperty('note');
  });

  it('leaves the note out of the add-customer form and its list page', async () => {
    const answer = await app.form('/customers', { ...CUSTOMER, name: 'Form Add', email: 'form.add@example.com' });
    expect(answer.status).toBe(303);
    expect((await app.get('/customers')).text).not.toContain(MARKER);
  });

  it('skips the holder row in the import and keeps the note', async () => {
    const csv = `name,email,addressLine1,addressLine2,city,postcode,country\nImport Holder,note.holder@example.com,1 Road,,Town,T1,Land\n`;
    const result = await importCustomers(app.db.pool, readCustomerCsv(Buffer.from(csv)));
    expect(result.added).toBe(0);
    const note = await app.db.pool.query('SELECT note FROM customers WHERE id = $1', [holderId]);
    expect(note.rows[0].note).toBe(MARKER);
  });
});
