import { afterEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { adminSession, startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';

describe('warehouses API: update one warehouse by PUT', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** A PUT made with a session cookie and optional headers, not the helper's (which has no put). */
  async function putWith(base: string, path: string, body: unknown, token: string | undefined, headers: Record<string, string> = {}) {
    const cookie: Record<string, string> = token === undefined ? {} : { cookie: `session=${token}` };
    const response = await fetch(base + path, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', ...cookie, ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, json: text.startsWith('{') ? JSON.parse(text) : undefined };
  }

  async function mainId(test: TestApp): Promise<number> {
    const list = await test.get('/api/warehouses');
    return list.json.warehouses.find((warehouse: { name: string }) => warehouse.name === 'Main').id;
  }

  async function mainRow(test: TestApp) {
    return (await test.db.pool.query("SELECT id, name, city, phone FROM warehouses WHERE name = 'Main'")).rows[0];
  }

  it('refuses a PUT from another site with 403 foreign_origin and changes no row', async () => {
    app = await startApp();
    const id = await mainId(app);
    const before = await mainRow(app);
    const answer = await putWith(app.base, `/api/warehouses/${id}`, { city: 'Elsewhere', phone: '555' }, app.session, {
      origin: 'http://evil.example',
    });
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('foreign_origin');
    expect(await mainRow(app)).toEqual(before);
  });

  it('refuses a PUT from another site to an unknown path with 403 foreign_origin, as a POST is', async () => {
    app = await startApp();
    const answer = await putWith(app.base, '/api/nope', {}, app.session, { origin: 'http://evil.example' });
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('foreign_origin');
  });

  it('lets an admin change the city and phone, and answers the warehouse as the read does', async () => {
    app = await startApp();
    const id = await mainId(app);
    const token = await adminSession(app);
    const answer = await putWith(app.base, `/api/warehouses/${id}`, { city: 'Reading', phone: '0118 555 0100' }, token);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ id, name: 'Main', city: 'Reading', phone: '0118 555 0100', hours: '' });
    expect(answer.json).toEqual((await app.get(`/api/warehouses/${id}`)).json);
  });

  it('refuses a staff account with 403 not_allowed and changes no row', async () => {
    app = await startApp();
    const id = await mainId(app);
    const before = await mainRow(app);
    const hash = await hashPassword('helper-secret');
    const staffId = await createAccount(app.db.pool, 'staff-update@helper.example.com', hash, 'staff', null);
    const token = await createSession(app.db.pool, staffId);
    const answer = await putWith(app.base, `/api/warehouses/${id}`, { city: 'Reading', phone: '555' }, token);
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('not_allowed');
    expect(await mainRow(app)).toEqual(before);
  });

  it('answers a staff account with a body that is not JSON 400 invalid_input, and changes no row', async () => {
    app = await startApp();
    const id = await mainId(app);
    const before = await mainRow(app);
    const hash = await hashPassword('helper-secret');
    const staffId = await createAccount(app.db.pool, 'staff-badbody@helper.example.com', hash, 'staff', null);
    const token = await createSession(app.db.pool, staffId);
    const answer = await putWith(app.base, `/api/warehouses/${id}`, 'not json', token);
    expect(answer.status).toBe(400);
    expect(answer.json.error.code).toBe('invalid_input');
    expect(await mainRow(app)).toEqual(before);
  });

  it('refuses a customer account with 403 not_allowed and changes no row', async () => {
    app = await startApp();
    const id = await mainId(app);
    const before = await mainRow(app);
    const customer = (await app.post('/api/customers', { ...CUSTOMER, name: 'Update Customer', email: 'update-customer@example.com' })).json;
    const hash = await hashPassword('customer-secret');
    const accountId = await createAccount(app.db.pool, 'update-customer@example.com', hash, 'customer', customer.id);
    const token = await createSession(app.db.pool, accountId);
    const answer = await putWith(app.base, `/api/warehouses/${id}`, { city: 'Reading', phone: '555' }, token);
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('not_allowed');
    expect(await mainRow(app)).toEqual(before);
  });

  it('refuses a missing, empty or blank city with 400 invalid_input and changes no row', async () => {
    app = await startApp();
    const id = await mainId(app);
    const before = await mainRow(app);
    const token = await adminSession(app);
    for (const body of [{ phone: '555' }, { city: '', phone: '555' }, { city: '   ', phone: '555' }]) {
      const answer = await putWith(app.base, `/api/warehouses/${id}`, body, token);
      expect(answer.status).toBe(400);
      expect(answer.json.error.code).toBe('invalid_input');
    }
    expect(await mainRow(app)).toEqual(before);
  });

  it('accepts a city of 100 characters and refuses one of 101', async () => {
    app = await startApp();
    const id = await mainId(app);
    const token = await adminSession(app);
    const long = await putWith(app.base, `/api/warehouses/${id}`, { city: 'c'.repeat(101), phone: '' }, token);
    expect(long.status).toBe(400);
    expect(long.json.error.code).toBe('invalid_input');
    const exact = await putWith(app.base, `/api/warehouses/${id}`, { city: 'c'.repeat(100), phone: '' }, token);
    expect(exact.status).toBe(200);
    expect(exact.json.city).toBe('c'.repeat(100));
  });

  it('refuses a phone of 41 characters or a phone that is a number, and changes no row', async () => {
    app = await startApp();
    const id = await mainId(app);
    const before = await mainRow(app);
    const token = await adminSession(app);
    for (const phone of ['1'.repeat(41), 555]) {
      const answer = await putWith(app.base, `/api/warehouses/${id}`, { city: 'Reading', phone }, token);
      expect(answer.status).toBe(400);
      expect(answer.json.error.code).toBe('invalid_input');
    }
    expect(await mainRow(app)).toEqual(before);
  });

  it('stores an empty phone when the request leaves the phone out', async () => {
    app = await startApp();
    const id = await mainId(app);
    const token = await adminSession(app);
    await putWith(app.base, `/api/warehouses/${id}`, { city: 'Reading', phone: '0118 555 0100' }, token);
    const answer = await putWith(app.base, `/api/warehouses/${id}`, { city: 'Leeds' }, token);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ id, name: 'Main', city: 'Leeds', phone: '', hours: '' });
  });

  it('ignores a name in the request, and the name stays Main', async () => {
    app = await startApp();
    const id = await mainId(app);
    const token = await adminSession(app);
    const answer = await putWith(app.base, `/api/warehouses/${id}`, { name: 'Other', city: 'Reading', phone: '' }, token);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ id, name: 'Main', city: 'Reading', phone: '', hours: '' });
  });

  it('answers 404 not_found for an unknown id or a malformed id, for an admin', async () => {
    app = await startApp();
    const id = await mainId(app);
    const token = await adminSession(app);
    for (const path of ['/api/warehouses/999999', '/api/warehouses/abc', `/api/warehouses/0${id}`]) {
      const answer = await putWith(app.base, path, { city: 'Reading', phone: '' }, token);
      expect(answer.status).toBe(404);
      expect(answer.json.error.code).toBe('not_found');
    }
  });

  it('answers a staff account 403 not_allowed for an unknown id, because the admin check comes first', async () => {
    app = await startApp();
    const hash = await hashPassword('helper-secret');
    const staffId = await createAccount(app.db.pool, 'staff-unknown@helper.example.com', hash, 'staff', null);
    const token = await createSession(app.db.pool, staffId);
    const answer = await putWith(app.base, '/api/warehouses/999999', { city: 'Reading', phone: '' }, token);
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('not_allowed');
  });
});
