import { afterEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { startApp, type TestApp } from './helpers/app.js';

describe('warehouses API: one warehouse by id', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  /** A request made with the session of an account of its own, not the helper's. */
  async function getWith(base: string, path: string, token: string) {
    const response = await fetch(base + path, { headers: { cookie: `session=${token}` } });
    return { status: response.status, json: await response.json() };
  }

  async function mainId(test: TestApp): Promise<number> {
    const list = await test.get('/api/warehouses');
    return list.json.warehouses.find((warehouse: { name: string }) => warehouse.name === 'Main').id;
  }

  it('answers an admin or staff account with the id, name, city and phone of a known warehouse', async () => {
    app = await startApp();
    const id = await mainId(app);
    const answer = await app.get(`/api/warehouses/${id}`);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ id, name: 'Main', city: 'Millbrook', phone: '', hours: '' });
  });

  it('answers a staff account with the warehouse', async () => {
    app = await startApp();
    const id = await mainId(app);
    const hash = await hashPassword('helper-secret');
    const staffId = await createAccount(app.db.pool, 'staff-read@helper.example.com', hash, 'staff', null);
    const token = await createSession(app.db.pool, staffId);
    const answer = await getWith(app.base, `/api/warehouses/${id}`, token);
    expect(answer.status).toBe(200);
    expect(answer.json).toEqual({ id, name: 'Main', city: 'Millbrook', phone: '', hours: '' });
  });

  it('answers 404 not_found for an unknown id', async () => {
    app = await startApp();
    const answer = await app.get('/api/warehouses/999999');
    expect(answer.status).toBe(404);
    expect(answer.json.error.code).toBe('not_found');
  });

  it('answers 404 not_found for a malformed id such as abc or 01', async () => {
    app = await startApp();
    const id = await mainId(app);
    for (const bad of ['abc', `0${id}`]) {
      const answer = await app.get(`/api/warehouses/${bad}`);
      expect(answer.status).toBe(404);
      expect(answer.json.error.code).toBe('not_found');
    }
  });

  it('refuses a customer account with 403 not_allowed', async () => {
    app = await startApp();
    const id = await mainId(app);
    const customer = (await app.post('/api/customers', { ...CUSTOMER, name: 'Driver Customer', email: 'driver-customer@example.com' })).json;
    const hash = await hashPassword('customer-secret');
    const accountId = await createAccount(app.db.pool, 'driver-customer@example.com', hash, 'customer', customer.id);
    const token = await createSession(app.db.pool, accountId);
    const answer = await getWith(app.base, `/api/warehouses/${id}`, token);
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('not_allowed');
  });

  it('answers a signed-out request with 401', async () => {
    app = await startApp({ session: false });
    const answer = await app.get('/api/warehouses/1');
    expect(answer.status).toBe(401);
  });
});
