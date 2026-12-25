import { readFileSync } from 'node:fs';
import type pg from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccountAs, setAccountActive, signIn, type SessionAccount } from '../src/accounts/service.js';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession, findSessionAccount, listAccounts } from '../src/accounts/store.js';
import { send } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { createTestDatabase, type TestDatabase } from './helpers/database.js';

const WRONG = 'The email or password is wrong';
const ADMIN_LOCK = "SELECT id FROM accounts WHERE role = 'admin' AND active ORDER BY id FOR UPDATE";

/** Waits until at least `atLeast` sessions of this database are waiting on a lock. A real lock wait, not a sleep. */
async function waitForLockWait(pool: pg.Pool, atLeast: number): Promise<void> {
  const deadline = Date.now() + 10_000;
  for (;;) {
    const { rows } = await pool.query(
      `SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`,
    );
    if (rows[0].n >= atLeast) return;
    if (Date.now() > deadline) throw new Error('no session waited on a lock');
    await new Promise((done) => setTimeout(done, 20));
  }
}

/**
 * Tracks an operation without ever rejecting: `outcome` resolves to the settled result, and `settled()` tells
 * whether the operation has finished yet.
 */
function track<T>(promise: Promise<T>) {
  let done = false;
  const outcome = promise.then(
    (value) => {
      done = true;
      return { status: 'fulfilled' as const, value };
    },
    (reason: unknown) => {
      done = true;
      return { status: 'rejected' as const, reason };
    },
  );
  return { settled: () => done, outcome };
}

describe('switched-off accounts: sign-in and sessions', () => {
  let db: TestDatabase;

  beforeEach(async () => {
    db = await createTestDatabase();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await db.drop();
  });

  const sessions = async (id: number) =>
    (await db.pool.query('SELECT count(*)::int AS n FROM sessions WHERE account_id = $1', [id])).rows[0].n as number;

  it('refuses a switched-off account with its correct password, with the same error and log line as a wrong password', async () => {
    const logs = vi.spyOn(console, 'log').mockImplementation(() => {});
    await createAccount(db.pool, 'off@example.com', await hashPassword('secret'), 'admin', null);
    await db.pool.query('UPDATE accounts SET active = false');

    await expect(signIn(db.pool, 'off@example.com', 'secret')).rejects.toMatchObject({
      status: 401,
      code: 'wrong_credentials',
      message: WRONG,
    });
    const offLog = logs.mock.calls.at(-1);
    logs.mockClear();
    await expect(signIn(db.pool, 'off@example.com', 'nope')).rejects.toMatchObject({ code: 'wrong_credentials' });
    expect(logs.mock.calls.at(-1)).toEqual(offLog);
  });

  it('finds no session for an account that is switched off', async () => {
    const id = await createAccount(db.pool, 'off@example.com', 'hash-1', 'admin', null);
    const token = await createSession(db.pool, id);
    await db.pool.query('UPDATE accounts SET active = false WHERE id = $1', [id]);
    expect(await findSessionAccount(db.pool, token)).toBeUndefined();
  });

  it('refuses a session of an account that is switched off with 401 sign_in_required on the next request', async () => {
    const app: TestApp = await startApp({ session: false });
    try {
      const id = await createAccount(app.db.pool, 'off@example.com', 'hash-1', 'admin', null);
      const token = await createSession(app.db.pool, id);
      await app.db.pool.query('UPDATE accounts SET active = false WHERE id = $1', [id]);
      const me = await fetch(app.base + '/api/me', { headers: { cookie: `session=${token}` } });
      expect(me.status).toBe(401);
      expect((await me.json()).error.code).toBe('sign_in_required');
    } finally {
      await app.stop();
    }
  });

  it('answers the same wrong_credentials on both sign-in routes for an account that is switched off', async () => {
    const app: TestApp = await startApp({ session: false });
    try {
      await createAccount(app.db.pool, 'off@example.com', await hashPassword('secret'), 'admin', null);
      await app.db.pool.query('UPDATE accounts SET active = false');

      const apiOff = await app.post('/api/sign-in', { email: 'off@example.com', password: 'secret' });
      const apiWrong = await app.post('/api/sign-in', { email: 'off@example.com', password: 'nope' });
      expect(apiOff.status).toBe(401);
      expect(apiOff.json.error.code).toBe('wrong_credentials');
      expect(apiOff.text).toBe(apiWrong.text);

      const formOff = await app.form('/sign-in', { email: 'off@example.com', password: 'secret' });
      const formWrong = await app.form('/sign-in', { email: 'off@example.com', password: 'nope' });
      expect(formOff.status).toBe(401);
      expect(formOff.text).toContain('data-code="wrong_credentials"');
      expect(formOff.text).toBe(formWrong.text);
    } finally {
      await app.stop();
    }
  });

  it('refuses a sign-in that waits on a switch-off, and writes no session', async () => {
    const logs = vi.spyOn(console, 'log').mockImplementation(() => {});
    const id = await createAccount(db.pool, 'race@example.com', await hashPassword('secret'), 'admin', null);
    const holder = await db.pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('UPDATE accounts SET active = false WHERE id = $1', [id]);
      const attempt = track(signIn(db.pool, 'race@example.com', 'secret'));
      await waitForLockWait(db.pool, 1);
      expect(attempt.settled()).toBe(false);
      await holder.query('COMMIT');
      expect(await attempt.outcome).toMatchObject({
        status: 'rejected',
        reason: { status: 401, code: 'wrong_credentials', message: WRONG },
      });
      expect(logs.mock.calls.some(([line]) => line === 'wrong credentials')).toBe(true);
      expect(await sessions(id)).toBe(0);
    } finally {
      holder.release();
    }
  });

  it('refuses createSession during a switch-off, with wrong_credentials, and writes no session', async () => {
    const id = await createAccount(db.pool, 'race2@example.com', 'hash-1', 'admin', null);
    const holder = await db.pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('UPDATE accounts SET active = false WHERE id = $1', [id]);
      const attempt = track(createSession(db.pool, id));
      await waitForLockWait(db.pool, 1);
      expect(attempt.settled()).toBe(false);
      await holder.query('COMMIT');
      expect(await attempt.outcome).toMatchObject({
        status: 'rejected',
        reason: { status: 401, code: 'wrong_credentials', message: WRONG },
      });
      expect(await sessions(id)).toBe(0);
    } finally {
      holder.release();
    }
  });
});

describe('admin switches accounts on and off', () => {
  let db: TestDatabase;

  beforeEach(async () => {
    db = await createTestDatabase();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await db.drop();
  });

  const make = (email: string, role: 'admin' | 'staff') => createAccount(db.pool, email, 'hash-1', role, null);
  // The caller as the gate hands it over: the stored account, without its password hash.
  const asCaller = async (id: number): Promise<SessionAccount> => {
    const { rows } = await db.pool.query('SELECT id, email, role, customer_id, active FROM accounts WHERE id = $1', [id]);
    const row = rows[0];
    return { id: row.id, email: row.email, role: row.role, customerId: row.customer_id, active: row.active };
  };
  const activeIds = async () =>
    (await db.pool.query('SELECT id FROM accounts WHERE active ORDER BY id')).rows.map((row) => row.id as number);

  it('lists every account with id, email, role, customerId and active, and no password hash', async () => {
    const admin = await make('b@example.com', 'admin');
    const staff = await make('a@example.com', 'staff');
    await db.pool.query('UPDATE accounts SET active = false WHERE id = $1', [staff]);
    const list = await listAccounts(db.pool);
    expect(list).toEqual([
      { id: staff, email: 'a@example.com', role: 'staff', customerId: null, active: false },
      { id: admin, email: 'b@example.com', role: 'admin', customerId: null, active: true },
    ]);
    expect(JSON.stringify(list)).not.toContain('hash-1');
    for (const row of list) expect(Object.keys(row)).not.toContain('passwordHash');
  });

  it('refuses each switch with nothing changed: no caller, a non-admin, the caller\'s own id, an unknown id', async () => {
    const admin = await make('admin@example.com', 'admin');
    const staff = await make('staff@example.com', 'staff');
    const before = await activeIds();

    await expect(setAccountActive(db.pool, undefined, staff, false)).rejects.toMatchObject({
      status: 401,
      code: 'sign_in_required',
    });
    await expect(setAccountActive(db.pool, await asCaller(staff), admin, false)).rejects.toMatchObject({
      status: 403,
      code: 'not_allowed',
    });
    await expect(setAccountActive(db.pool, await asCaller(admin), admin, false)).rejects.toMatchObject({
      status: 403,
      code: 'not_allowed',
      message: 'An admin cannot switch their own account on or off',
    });
    await expect(setAccountActive(db.pool, await asCaller(admin), 999_999, false)).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
    });
    expect(await activeIds()).toEqual(before);
  });

  it('refuses a caller that says admin but is no longer an active admin in the database, with nothing changed', async () => {
    const first = await make('first@example.com', 'admin');
    const second = await make('second@example.com', 'admin');
    const stale = await asCaller(first);
    await db.pool.query("UPDATE accounts SET role = 'staff' WHERE id = $1", [first]);
    await expect(setAccountActive(db.pool, stale, second, false)).rejects.toMatchObject({
      status: 403,
      code: 'not_allowed',
    });
    expect(await activeIds()).toEqual([first, second]);

    await db.pool.query("UPDATE accounts SET role = 'admin', active = false WHERE id = $1", [first]);
    await expect(setAccountActive(db.pool, stale, second, false)).rejects.toMatchObject({
      status: 403,
      code: 'not_allowed',
    });
    expect((await db.pool.query('SELECT active FROM accounts WHERE id = $1', [second])).rows[0].active).toBe(true);
  });

  it('removes the sessions of an account when it is switched off, and switching it on does not revive them', async () => {
    const admin = await make('admin@example.com', 'admin');
    const staff = await make('staff@example.com', 'staff');
    const token = await createSession(db.pool, staff);

    expect(await setAccountActive(db.pool, await asCaller(admin), staff, false)).toEqual({ id: staff, active: false });
    expect((await db.pool.query('SELECT count(*)::int AS n FROM sessions WHERE account_id = $1', [staff])).rows[0].n).toBe(0);

    expect(await setAccountActive(db.pool, await asCaller(admin), staff, true)).toEqual({ id: staff, active: true });
    expect(await findSessionAccount(db.pool, token)).toBeUndefined();
  });

  it('lets exactly one of two admins switch the other off when they do it at the same time', async () => {
    const first = await make('first@example.com', 'admin');
    const second = await make('second@example.com', 'admin');
    const callerFirst = await asCaller(first);
    const callerSecond = await asCaller(second);
    const holder = await db.pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query(ADMIN_LOCK);
      const one = track(setAccountActive(db.pool, callerFirst, second, false));
      const two = track(setAccountActive(db.pool, callerSecond, first, false));
      await waitForLockWait(db.pool, 2);
      await holder.query('COMMIT');
      const results = await Promise.all([one.outcome, two.outcome]);
      const won = results.filter((result) => result.status === 'fulfilled');
      const refused = results.filter((result) => result.status === 'rejected');
      expect(won).toHaveLength(1);
      expect(refused).toHaveLength(1);
      expect(refused[0]).toMatchObject({ reason: { status: 403, code: 'not_allowed' } });
      const left = await db.pool.query("SELECT count(*)::int AS n FROM accounts WHERE role = 'admin' AND active");
      expect(left.rows[0].n).toBe(1);
    } finally {
      holder.release();
    }
  });

  it('takes the admin-rows lock first, and before the target row is updated', async () => {
    const admin = await make('admin@example.com', 'admin');
    const staff = await make('staff@example.com', 'staff');
    const statements: string[] = [];
    // A stand-in for the pool that hands out clients which record every statement, in order.
    const recording = {
      connect: async () => {
        const client = await db.pool.connect();
        const run = client.query.bind(client) as (...args: unknown[]) => unknown;
        const recorder = (text: string | { text: string }, values?: unknown[]) => {
          statements.push((typeof text === 'string' ? text : text.text).replace(/\s+/g, ' ').trim());
          return run(text, values);
        };
        client.query = recorder as unknown as typeof client.query;
        return client;
      },
      query: db.pool.query.bind(db.pool),
    } as unknown as pg.Pool;

    await setAccountActive(recording, await asCaller(admin), staff, false);
    const lockAt = statements.indexOf(ADMIN_LOCK);
    const updateAt = statements.findIndex((text) => text.startsWith('UPDATE accounts SET active'));
    expect(lockAt).toBeGreaterThan(-1);
    expect(updateAt).toBeGreaterThan(lockAt);
  });

  it('makes a switch of a staff account wait while another transaction holds the admin rows', async () => {
    const admin = await make('admin@example.com', 'admin');
    const staff = await make('staff@example.com', 'staff');
    const caller = await asCaller(admin);
    const holder = await db.pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query(ADMIN_LOCK);
      const attempt = track(setAccountActive(db.pool, caller, staff, false));
      await waitForLockWait(db.pool, 1);
      expect(attempt.settled()).toBe(false);
      await holder.query('COMMIT');
      expect(await attempt.outcome).toEqual({ status: 'fulfilled', value: { id: staff, active: false } });
    } finally {
      holder.release();
    }
  });

  it('lets two switches on of an admin who is off both succeed, when the second queues behind the first', async () => {
    // The off admin has the lowest id, so a switch that locks the admin rows in id order meets it first.
    const off = await make('off@example.com', 'admin');
    const first = await make('first@example.com', 'admin');
    const second = await make('second@example.com', 'admin');
    await db.pool.query('UPDATE accounts SET active = false WHERE id = $1', [off]);
    const callerFirst = await asCaller(first);
    const callerSecond = await asCaller(second);
    const holder = await db.pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('SELECT id FROM accounts WHERE id = $1 FOR UPDATE', [first]);
      const one = track(setAccountActive(db.pool, callerFirst, off, true));
      await waitForLockWait(db.pool, 1);
      expect(one.settled()).toBe(false);
      // Another session switches the admin on while the first switch waits, so the second switch sees it as on.
      await db.pool.query('UPDATE accounts SET active = true WHERE id = $1', [off]);
      const two = track(setAccountActive(db.pool, callerSecond, off, true));
      await waitForLockWait(db.pool, 2);
      expect(two.settled()).toBe(false);
      await holder.query('COMMIT');
      expect(await one.outcome).toEqual({ status: 'fulfilled', value: { id: off, active: true } });
      expect(await two.outcome).toEqual({ status: 'fulfilled', value: { id: off, active: true } });
    } finally {
      holder.release();
    }
  });

  it('creates nothing when the caller is switched off while the password is being hashed', async () => {
    const admin = await make('admin@example.com', 'admin');
    await make('other@example.com', 'admin');
    const caller = await asCaller(admin);
    const count = async () => (await db.pool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n as number;
    const before = await count();
    const holder = await db.pool.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('UPDATE accounts SET active = false WHERE id = $1', [admin]);
      const attempt = track(
        createAccountAs(db.pool, caller, { email: 'new@example.com', password: 'secret-pass-123', role: 'staff' }),
      );
      await waitForLockWait(db.pool, 1);
      expect(attempt.settled()).toBe(false);
      await holder.query('COMMIT');
      expect(await attempt.outcome).toMatchObject({
        status: 'rejected',
        reason: { status: 403, code: 'not_allowed' },
      });
      expect(await count()).toBe(before);
    } finally {
      holder.release();
    }
  });
});

describe('the admin accounts page', () => {
  let app: TestApp;
  let admin: string;
  let staff: string;
  let customer: string;
  let customerId: number;

  beforeEach(async () => {
    app = await startApp({ session: false });
    const { rows } = await app.db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Harbour', 'orders@harbour.example.com', '1 Quay', '', 'Town', 'AB1', 'GB') RETURNING id`,
    );
    customerId = rows[0].id;
    const signedIn = async (email: string, role: 'admin' | 'staff' | 'customer', customer: number | null = null) =>
      createSession(app.db.pool, await createAccount(app.db.pool, email, 'hash-1', role, customer));
    admin = await signedIn('admin@example.com', 'admin');
    staff = await signedIn('staff@example.com', 'staff');
    customer = await signedIn('cust@example.com', 'customer', customerId);
    await createAccount(app.db.pool, 'off@example.com', 'hash-1', 'staff', null);
    await app.db.pool.query("UPDATE accounts SET active = false WHERE email = 'off@example.com'");
  });

  afterEach(async () => {
    await app.stop();
  });

  it('shows admin every account with its email, role, customer id and on or off state, and no password hash', async () => {
    const answer = await send(app, 'GET', '/admin/accounts', admin);
    expect(answer.status).toBe(200);
    for (const email of ['admin@example.com', 'staff@example.com', 'cust@example.com', 'off@example.com']) {
      expect(answer.text).toContain(email);
    }
    expect(answer.text).toContain(String(customerId));
    expect(answer.text).toContain('>On<');
    expect(answer.text).toContain('>Off<');
    expect(answer.text).not.toContain('hash-1');
    expect(answer.text).not.toContain('scrypt');
  });

  it('shows an email with < and & escaped', async () => {
    await createAccount(app.db.pool, 'a<b&c@example.test', 'hash-1', 'staff', null);
    const answer = await send(app, 'GET', '/admin/accounts', admin);
    expect(answer.text).toContain('a&lt;b&amp;c@example.test');
    expect(answer.text).not.toContain('a<b&c');
  });

  it('answers a staff or customer session 403 not_allowed, with no account data', async () => {
    for (const token of [staff, customer]) {
      const answer = await send(app, 'GET', '/admin/accounts', token);
      expect(answer.status).toBe(403);
      expect(answer.text).toContain('data-code="not_allowed"');
      expect(answer.text).not.toContain('admin@example.com');
      expect(answer.text).not.toContain('off@example.com');
    }
  });

  it('sends a request with no session to sign-in', async () => {
    const answer = await send(app, 'GET', '/admin/accounts');
    expect(answer.status).toBe(303);
    expect(answer.location).toBe('/sign-in');
  });

  it('shows the Accounts link to an admin only', async () => {
    expect((await send(app, 'GET', '/orders', admin)).text).toContain('href="/admin/accounts"');
    expect((await send(app, 'GET', '/orders', staff)).text).not.toContain('href="/admin/accounts"');
    expect((await send(app, 'GET', '/orders', customer)).text).not.toContain('href="/admin/accounts"');
  });

  it("shows no switch form on the viewer's own row, and a switch form on every other row", async () => {
    const { rows } = await app.db.pool.query('SELECT id, email FROM accounts');
    const own = rows.find((row) => row.email === 'admin@example.com');
    const answer = await send(app, 'GET', '/admin/accounts', admin);
    expect(answer.text).not.toContain(`action="/admin/accounts/${own.id}/active"`);
    for (const row of rows.filter((row) => row.email !== 'admin@example.com')) {
      expect(answer.text).toContain(`action="/admin/accounts/${row.id}/active"`);
    }
  });
});

describe('the add-account form on the admin accounts page', () => {
  let app: TestApp;
  let admin: string;
  let staff: string;
  let customer: string;
  let customerId: number;

  beforeEach(async () => {
    app = await startApp({ session: false });
    const { rows } = await app.db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Harbour', 'orders@harbour.example.com', '1 Quay', '', 'Town', 'AB1', 'GB') RETURNING id`,
    );
    customerId = rows[0].id;
    const signedIn = async (email: string, role: 'admin' | 'staff' | 'customer', customer: number | null = null) =>
      createSession(app.db.pool, await createAccount(app.db.pool, email, 'hash-1', role, customer));
    admin = await signedIn('admin@example.com', 'admin');
    staff = await signedIn('staff@example.com', 'staff');
    customer = await signedIn('cust@example.com', 'customer', customerId);
    await createAccount(app.db.pool, 'taken@example.com', 'hash-1', 'staff', null);
  });

  afterEach(async () => {
    await app.stop();
  });

  const count = async () => (await app.db.pool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n as number;
  const dataCode = (text: string) => /data-code="([^"]+)"/.exec(text)?.[1];
  const formPost = (fields: Record<string, string>, token?: string) =>
    app.form('/admin/accounts', fields, token === undefined ? {} : { cookie: `session=${token}` });

  it('answers each refusal the way POST /api/accounts does for the same input, and creates nothing', async () => {
    const good = { email: 'new@example.com', password: 'secret-pass-123' };
    const cases: { name: string; form: Record<string, string>; json: Record<string, unknown> }[] = [
      {
        name: 'email in use',
        form: { ...good, email: 'taken@example.com', role: 'staff' },
        json: { ...good, email: 'taken@example.com', role: 'staff' },
      },
      {
        name: 'customer role without a customer',
        form: { ...good, role: 'customer', customerId: '' },
        json: { ...good, role: 'customer' },
      },
      {
        name: 'admin role with a customer',
        form: { ...good, role: 'admin', customerId: String(customerId) },
        json: { ...good, role: 'admin', customerId },
      },
      {
        name: 'staff role with a customer',
        form: { ...good, role: 'staff', customerId: String(customerId) },
        json: { ...good, role: 'staff', customerId },
      },
      { name: 'unknown role', form: { ...good, role: 'owner' }, json: { ...good, role: 'owner' } },
      { name: 'blank email', form: { ...good, email: '   ', role: 'staff' }, json: { ...good, email: '   ', role: 'staff' } },
      { name: 'blank password', form: { ...good, password: '', role: 'staff' }, json: { ...good, password: '', role: 'staff' } },
    ];
    const before = await count();
    for (const item of cases) {
      const api = await send(app, 'POST', '/api/accounts', admin, item.json);
      const form = await formPost(item.form, admin);
      expect(form.status, item.name).toBe(api.status);
      expect(dataCode(form.text), item.name).toBe(api.json.error.code);
      expect(await count(), item.name).toBe(before);
    }
  });

  it('creates an account from the form and redirects to the page, for a customer and for a blank customer on staff', async () => {
    const customerForm = await formPost(
      { email: ' Ann@Example.COM ', password: 'secret-pass-123', role: 'customer', customerId: String(customerId) },
      admin,
    );
    expect(customerForm.status).toBe(303);
    expect(customerForm.location).toBe('/admin/accounts');

    const staffForm = await formPost({ email: 'desk@example.com', password: 'secret-pass-123', role: 'staff', customerId: '' }, admin);
    expect(staffForm.status).toBe(303);

    const list = await send(app, 'GET', '/admin/accounts', admin);
    expect(list.text).toContain('ann@example.com');
    expect(list.text).toContain('desk@example.com');
    const { rows } = await app.db.pool.query("SELECT role, customer_id FROM accounts WHERE email = 'ann@example.com'");
    expect(rows).toEqual([{ role: 'customer', customer_id: customerId }]);
  });

  it('answers a staff or customer session 403 before any field is checked, and creates nothing', async () => {
    const before = await count();
    for (const token of [staff, customer]) {
      const answer = await formPost({ email: 'x', password: '', role: 'owner', customerId: 'abc' }, token);
      expect(answer.status).toBe(403);
      expect(dataCode(answer.text)).toBe('not_allowed');
    }
    expect(await count()).toBe(before);
  });

  it('sends a request with no session to sign-in', async () => {
    const answer = await formPost({ email: 'new@example.com', password: 'secret-pass-123', role: 'staff' });
    expect(answer.status).toBe(303);
    expect(answer.location).toBe('/sign-in');
  });
});

describe('the switch form on the admin accounts page', () => {
  let app: TestApp;
  let admin: string;
  let adminId: number;
  let staff: string;
  let customer: string;
  let target: number;
  let targetToken: string;

  beforeEach(async () => {
    app = await startApp({ session: false });
    const { rows } = await app.db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Harbour', 'orders@harbour.example.com', '1 Quay', '', 'Town', 'AB1', 'GB') RETURNING id`,
    );
    const customerId = rows[0].id as number;
    adminId = await createAccount(app.db.pool, 'admin@example.com', 'hash-1', 'admin', null);
    admin = await createSession(app.db.pool, adminId);
    staff = await createSession(app.db.pool, await createAccount(app.db.pool, 'staff@example.com', 'hash-1', 'staff', null));
    customer = await createSession(app.db.pool, await createAccount(app.db.pool, 'cust@example.com', 'hash-1', 'customer', customerId));
    target = await createAccount(app.db.pool, 'target@example.com', 'hash-1', 'staff', null);
    targetToken = await createSession(app.db.pool, target);
  });

  afterEach(async () => {
    await app.stop();
  });

  const count = async () => (await app.db.pool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n as number;
  const activeOf = async (id: number) =>
    (await app.db.pool.query('SELECT active FROM accounts WHERE id = $1', [id])).rows[0]?.active as boolean | undefined;
  const dataCode = (text: string) => /data-code="([^"]+)"/.exec(text)?.[1];
  const switchForm = (id: number, fields: Record<string, string>, token?: string) =>
    app.form(`/admin/accounts/${id}/active`, fields, token === undefined ? {} : { cookie: `session=${token}` });

  it('switches an account off and on from the form: 303 to the page, and the state changes', async () => {
    const off = await switchForm(target, { active: 'off' }, admin);
    expect(off.status).toBe(303);
    expect(off.location).toBe('/admin/accounts');
    expect(await activeOf(target)).toBe(false);

    const on = await switchForm(target, { active: 'on' }, admin);
    expect(on.status).toBe(303);
    expect(await activeOf(target)).toBe(true);
  });

  it('answers a missing or unknown active value 400 invalid_input, and changes nothing', async () => {
    const bodies: Record<string, string>[] = [{}, { active: 'maybe' }, { active: 'ON' }];
    for (const fields of bodies) {
      const answer = await switchForm(target, fields, admin);
      expect(answer.status).toBe(400);
      expect(dataCode(answer.text)).toBe('invalid_input');
    }
    expect(await activeOf(target)).toBe(true);
    expect(await count()).toBe(4);
  });

  it('answers an unknown account id 404', async () => {
    const answer = await switchForm(999_999, { active: 'off' }, admin);
    expect(answer.status).toBe(404);
    expect(dataCode(answer.text)).toBe('not_found');
  });

  it('answers a staff or customer session 403 before the active value is checked, and changes nothing', async () => {
    for (const token of [staff, customer]) {
      const answer = await switchForm(target, { active: 'maybe' }, token);
      expect(answer.status).toBe(403);
      expect(dataCode(answer.text)).toBe('not_allowed');
    }
    expect(await activeOf(target)).toBe(true);
  });

  it('sends a request with no session to sign-in', async () => {
    const answer = await switchForm(target, { active: 'off' });
    expect(answer.status).toBe(303);
    expect(answer.location).toBe('/sign-in');
    expect(await activeOf(target)).toBe(true);
  });

  it('refuses an admin who posts their own id, and the account stays on', async () => {
    const answer = await switchForm(adminId, { active: 'off' }, admin);
    expect(answer.status).toBe(403);
    expect(dataCode(answer.text)).toBe('not_allowed');
    expect(await activeOf(adminId)).toBe(true);
  });

  it('signs a switched-off account out: its page redirects to sign-in and GET /api/me answers 401 on the next request', async () => {
    expect((await switchForm(target, { active: 'off' }, admin)).status).toBe(303);

    const page = await send(app, 'GET', '/orders', targetToken);
    expect(page.status).toBe(303);
    expect(page.location).toBe('/sign-in');

    const me = await send(app, 'GET', '/api/me', targetToken);
    expect(me.status).toBe(401);
    expect(me.json.error.code).toBe('sign_in_required');
  });
});

describe('documentation of the admin accounts page', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

  it('documents the page, its two posts, the switch-off answer and the refusals in docs/api.md', () => {
    const api = read('../docs/api.md');
    const accounts = api.slice(api.indexOf('## Accounts'), api.indexOf('## Products'));
    expect(accounts).toContain('/admin/accounts');
    expect(accounts).toContain('POST /admin/accounts/:id/active');
    expect(accounts).toContain('not_allowed');
    expect(accounts.split('\n').some((line) => line.includes('switched off') && line.includes('wrong_credentials'))).toBe(
      true,
    );
    expect(accounts).toMatch(/staff[^\n]*customer[^\n]*403 `not_allowed`|403 `not_allowed`[^\n]*staff/);
  });

  it('says in README.md that admins manage accounts in the browser and can switch them off and on', () => {
    const readme = read('../README.md');
    expect(readme).toContain('/admin/accounts');
    expect(readme).toContain('switch them off or on');
  });
});
