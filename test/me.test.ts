import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { startApp, type TestApp } from './helpers/app.js';

let app: TestApp;

beforeEach(async () => {
  app = await startApp();
});

afterEach(async () => {
  await app.stop();
});

const me = (cookie?: string) =>
  fetch(app.base + '/api/me', { headers: cookie === undefined ? {} : { cookie: `session=${cookie}` } });

async function customer(): Promise<number> {
  const { rows } = await app.db.pool.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
     VALUES ('Harbour', 'orders@harbour.example.com', '1 Quay', '', 'Town', 'AB1', 'GB') RETURNING id`,
  );
  return rows[0].id as number;
}

async function signedIn(email: string, role: 'admin' | 'staff' | 'customer', customerId: number | null) {
  const id = await createAccount(app.db.pool, email, await hashPassword('secret'), role, customerId);
  return createSession(app.db.pool, id);
}

describe('GET /api/me', () => {
  it('answers 401 sign_in_required with no cookie', async () => {
    const response = await me();
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: 'sign_in_required', message: 'Sign in first' },
    });
  });

  it('answers 401 sign_in_required for an unknown token', async () => {
    const response = await me('not-a-token');
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('sign_in_required');
  });

  it('answers the admin with email, role and a null customerId', async () => {
    const token = await signedIn('ann@example.com', 'admin', null);
    const response = await me(token);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ email: 'ann@example.com', role: 'admin', customerId: null });
  });

  it('answers the staff account with role staff and a null customerId', async () => {
    const token = await signedIn('sam@example.com', 'staff', null);
    expect(await (await me(token)).json()).toEqual({ email: 'sam@example.com', role: 'staff', customerId: null });
  });

  it('answers the customer account with its role and customer id', async () => {
    const id = await customer();
    const token = await signedIn('cust@example.com', 'customer', id);
    expect(await (await me(token)).json()).toEqual({ email: 'cust@example.com', role: 'customer', customerId: id });
  });

  it('never returns the password hash or the token', async () => {
    const token = await signedIn('ann@example.com', 'admin', null);
    const text = await (await me(token)).text();
    expect(text).not.toContain('password_hash');
    expect(text).not.toContain('scrypt$');
    expect(text).not.toContain(token);
  });
});
