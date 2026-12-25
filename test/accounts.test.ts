import { createHash, randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readSessionCookie } from '../src/accounts/cookie.js';
import type { TestApp } from './helpers/app.js';
import { startApp } from './helpers/app.js';
import { createAccountAs, ensureFirstAccount, signIn } from '../src/accounts/service.js';
import { dummyHash, hashPassword, verifyPassword } from '../src/accounts/passwords.js';
import { AppError } from '../src/http/errors.js';
import { MAX_ID } from '../src/http/input.js';
import {
  createAccount,
  createSession,
  deleteSession,
  findAccountByEmail,
  findSessionAccount,
} from '../src/accounts/store.js';
import { createTestDatabase, type TestDatabase } from './helpers/database.js';

let db: TestDatabase;

beforeEach(async () => {
  db = await createTestDatabase();
});

afterEach(async () => {
  await db.drop();
});

async function columns(table: string) {
  const { rows } = await db.pool.query(
    `SELECT column_name, data_type, is_nullable, column_default
       FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1
      ORDER BY ordinal_position`,
    [table],
  );
  return rows as { column_name: string; data_type: string; is_nullable: string; column_default: string | null }[];
}

describe('migration 014: accounts and sessions', () => {
  it('creates accounts with the expected columns', async () => {
    const cols = await columns('accounts');
    expect(cols.map((c) => c.column_name)).toEqual([
      'id',
      'email',
      'password_hash',
      'created_at',
      'role',
      'customer_id',
      'active',
    ]);
    expect(cols.find((c) => c.column_name === 'id')?.data_type).toBe('bigint');
    expect(cols.find((c) => c.column_name === 'email')).toMatchObject({ data_type: 'text', is_nullable: 'NO' });
    expect(cols.find((c) => c.column_name === 'password_hash')).toMatchObject({ data_type: 'text', is_nullable: 'NO' });
    expect(cols.find((c) => c.column_name === 'created_at')).toMatchObject({
      data_type: 'timestamp with time zone',
      is_nullable: 'NO',
    });
    expect(cols.find((c) => c.column_name === 'created_at')?.column_default).toContain('now()');
  });

  it('creates sessions with the expected columns and a primary key on token_hash', async () => {
    const cols = await columns('sessions');
    expect(cols.map((c) => c.column_name)).toEqual(['token_hash', 'account_id', 'created_at', 'expires_at']);
    expect(cols.find((c) => c.column_name === 'token_hash')).toMatchObject({ data_type: 'text', is_nullable: 'NO' });
    expect(cols.find((c) => c.column_name === 'account_id')).toMatchObject({ data_type: 'bigint', is_nullable: 'NO' });
    expect(cols.find((c) => c.column_name === 'created_at')).toMatchObject({
      data_type: 'timestamp with time zone',
      is_nullable: 'NO',
    });
    expect(cols.find((c) => c.column_name === 'expires_at')).toMatchObject({
      data_type: 'timestamp with time zone',
      is_nullable: 'NO',
    });
    const { rows } = await db.pool.query(
      `SELECT a.attname FROM pg_index i
         JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
        WHERE i.indrelid = 'sessions'::regclass AND i.indisprimary`,
    );
    expect(rows.map((r) => r.attname)).toEqual(['token_hash']);
  });

  it('has a unique index on lower(email) in accounts', async () => {
    const { rows } = await db.pool.query(
      `SELECT indexdef FROM pg_indexes WHERE tablename = 'accounts' AND indexdef LIKE 'CREATE UNIQUE INDEX%(lower(email))%'`,
    );
    expect(rows.map((r) => r.indexdef)).toEqual([
      'CREATE UNIQUE INDEX accounts_email_lower_key ON public.accounts USING btree (lower(email))',
    ]);
  });

  it('has a foreign key from sessions.account_id to accounts with on delete cascade', async () => {
    const { rows } = await db.pool.query(
      `SELECT confdeltype FROM pg_constraint
        WHERE conrelid = 'sessions'::regclass AND contype = 'f' AND confrelid = 'accounts'::regclass`,
    );
    expect(rows).toEqual([{ confdeltype: 'c' }]);
  });

  it('deletes the sessions of an account when the account is deleted', async () => {
    const { rows } = await db.pool.query(
      `INSERT INTO accounts (email, password_hash, role) VALUES ('a@example.com', 'x', 'admin') RETURNING id`,
    );
    const id = rows[0].id;
    await db.pool.query(
      `INSERT INTO sessions (token_hash, account_id, expires_at) VALUES ('h1', $1, now() + interval '1 day')`,
      [id],
    );
    await db.pool.query('DELETE FROM accounts WHERE id = $1', [id]);
    const left = await db.pool.query('SELECT count(*)::int AS n FROM sessions');
    expect(left.rows[0].n).toBe(0);
  });
});

describe('session cookie reading', () => {
  it('gives nothing when there is no cookie header', () => {
    expect(readSessionCookie(undefined)).toBeUndefined();
  });

  it('reads the session value among other cookies', () => {
    expect(readSessionCookie('a=1; session=abc; b=2')).toBe('abc');
  });

  it('matches the name exactly', () => {
    expect(readSessionCookie('xsession=abc')).toBeUndefined();
    expect(readSessionCookie('session_old=abc')).toBeUndefined();
  });

  it('treats an empty session value as no cookie', () => {
    expect(readSessionCookie('session=')).toBeUndefined();
  });

  it('returns the first of two session parts', () => {
    expect(readSessionCookie('session=first; session=second')).toBe('first');
  });
});

describe('sign-in service', () => {
  const WRONG = 'The email or password is wrong';
  let logs: ReturnType<typeof vi.spyOn>;
  let errors: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logs = vi.spyOn(console, 'log').mockImplementation(() => {});
    errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const account = async (email: string, password: string) =>
    createAccount(db.pool, email, await hashPassword(password), 'admin', null);

  const wrongCredentials = (promise: Promise<unknown>) =>
    expect(promise).rejects.toMatchObject({ status: 401, code: 'wrong_credentials', message: WRONG });

  it('returns a token for the correct pair', async () => {
    await account('ann@example.com', 'secret');
    expect(await signIn(db.pool, 'ann@example.com', 'secret')).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('gives the same 401 for every malformed or wrong input, without a database lookup', async () => {
    await account('ann@example.com', 'secret');
    const lookup = vi.spyOn(db.pool, 'query');
    const bad: [unknown, unknown][] = [
      ['ann@example.com', 'nope'],
      ['bob@example.com', 'secret'],
      ['', 'secret'],
      [undefined, 'secret'],
      [123, 'secret'],
      [{}, 'secret'],
      ['a\u0000@example.com', 'secret'],
      ['a'.repeat(250) + '@example.com', 'secret'],
      ['ann@example.com', ''],
      ['ann@example.com', undefined],
      ['ann@example.com', 123],
      ['ann@example.com', 'p'.repeat(1025)],
    ];
    for (const [email, password] of bad) {
      await wrongCredentials(signIn(db.pool, email, password));
    }
    const zeroByte = signIn(db.pool, 'a\u0000@example.com', 'secret');
    await expect(zeroByte).rejects.toBeInstanceOf(AppError);
    // Only the lookups of the unknown email reach the database; the malformed ones never do.
    expect(lookup.mock.calls.filter(([sql]) => String(sql).includes('FROM accounts'))).toHaveLength(2);
  });

  it('matches the email ignoring letter case and surrounding spaces', async () => {
    await account('ann@example.com', 'secret');
    expect(await signIn(db.pool, '  ANN@Example.com ', 'secret')).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('uses the password exactly as sent', async () => {
    await account('ann@example.com', ' secret ');
    expect(await signIn(db.pool, 'ann@example.com', ' secret ')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await wrongCredentials(signIn(db.pool, 'ann@example.com', 'secret'));
  });

  it('logs no email, password or token', async () => {
    await account('ann@example.com', 'secret');
    const token = await signIn(db.pool, 'ann@example.com', 'secret');
    await wrongCredentials(signIn(db.pool, 'ann@example.com', 'secret-wrong'));
    const printed = JSON.stringify([logs.mock.calls, errors.mock.calls]);
    expect(printed).not.toContain('ann@example.com');
    expect(printed).not.toContain('secret');
    expect(printed).not.toContain(token);
  });
});

describe('first account bootstrap', () => {
  let logs: ReturnType<typeof vi.spyOn>;
  let errors: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logs = vi.spyOn(console, 'log').mockImplementation(() => {});
    errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const count = async () => (await db.pool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n as number;
  const both = { ADMIN_EMAIL: '  Admin@Example.COM ', ADMIN_PASSWORD: 'admin-pass' };
  const printed = () => JSON.stringify([logs.mock.calls, errors.mock.calls]);

  it('creates one account from both settings, and a second call creates nothing more', async () => {
    await ensureFirstAccount(db.pool, both);
    await ensureFirstAccount(db.pool, both);
    const { rows } = await db.pool.query('SELECT email, password_hash FROM accounts');
    expect(rows).toHaveLength(1);
    expect(rows[0].email).toBe('admin@example.com');
    expect(rows[0].password_hash.startsWith('scrypt$')).toBe(true);
    expect(rows[0].password_hash).not.toContain('admin-pass');
  });

  it('gives the first account the role admin and no customer', async () => {
    await ensureFirstAccount(db.pool, both);
    const { rows } = await db.pool.query('SELECT role, customer_id FROM accounts');
    expect(rows).toEqual([{ role: 'admin', customer_id: null }]);
  });

  it('creates exactly one account when two starts run at the same time', async () => {
    await Promise.all([ensureFirstAccount(db.pool, both), ensureFirstAccount(db.pool, both)]);
    expect(await count()).toBe(1);
  });

  it('changes nothing when an account already exists', async () => {
    const before = await createAccount(db.pool, 'ann@example.com', await hashPassword('secret'), 'admin', null);
    const hashBefore = (await db.pool.query('SELECT password_hash FROM accounts')).rows[0].password_hash;
    await ensureFirstAccount(db.pool, both);
    const { rows } = await db.pool.query('SELECT id, email, password_hash FROM accounts');
    expect(rows).toEqual([{ id: before, email: 'ann@example.com', password_hash: hashBefore }]);
  });

  it('does nothing and logs nothing when both settings are missing or blank', async () => {
    await ensureFirstAccount(db.pool, {});
    await ensureFirstAccount(db.pool, { ADMIN_EMAIL: '  ', ADMIN_PASSWORD: '' });
    expect(await count()).toBe(0);
    expect(logs).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it('logs the missing setting and creates nothing when exactly one is set', async () => {
    await ensureFirstAccount(db.pool, { ADMIN_EMAIL: 'admin@example.com' });
    expect(logs.mock.calls).toEqual([['ADMIN_PASSWORD is not set; no first account is created']]);
    logs.mockClear();
    await ensureFirstAccount(db.pool, { ADMIN_EMAIL: '  ', ADMIN_PASSWORD: 'admin-pass' });
    expect(logs.mock.calls).toEqual([['ADMIN_EMAIL is not set; no first account is created']]);
    expect(await count()).toBe(0);
  });

  it('refuses over-limit or zero-byte settings, logs the setting but never its value', async () => {
    await ensureFirstAccount(db.pool, { ADMIN_EMAIL: 'a'.repeat(250) + '@example.com', ADMIN_PASSWORD: 'pw' });
    expect(logs.mock.calls.at(-1)?.[0]).toContain('ADMIN_EMAIL');
    expect(logs.mock.calls.at(-1)?.[0]).toContain('254');
    await ensureFirstAccount(db.pool, { ADMIN_EMAIL: 'admin@example.com', ADMIN_PASSWORD: 'p'.repeat(1025) });
    expect(logs.mock.calls.at(-1)?.[0]).toContain('ADMIN_PASSWORD');
    expect(logs.mock.calls.at(-1)?.[0]).toContain('1024');
    await ensureFirstAccount(db.pool, { ADMIN_EMAIL: 'a\u0000@example.com', ADMIN_PASSWORD: 'admin-pass' });
    expect(logs.mock.calls.at(-1)?.[0]).toContain('ADMIN_EMAIL');
    expect(logs.mock.calls.at(-1)?.[0]).toContain('zero byte');
    expect(await count()).toBe(0);
    expect(printed()).not.toContain('example.com');
    expect(printed()).not.toContain('admin-pass');
  });

  it('logs no password or email when the account is created', async () => {
    await ensureFirstAccount(db.pool, both);
    expect(logs.mock.calls).toEqual([['first account created']]);
    expect(printed()).not.toContain('admin-pass');
    expect(printed()).not.toContain('admin@example.com');
  });
});

describe('account and session store', () => {
  it('stores the trimmed, lower-cased email', async () => {
    await createAccount(db.pool, '  Ann@Example.COM ', 'hash-1', 'admin', null);
    const { rows } = await db.pool.query('SELECT email, password_hash FROM accounts');
    expect(rows).toEqual([{ email: 'ann@example.com', password_hash: 'hash-1' }]);
  });

  it('stores the role and the customer id of a customer account', async () => {
    const { rows: customer } = await db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Test', 'test@example.com', '1 Street', '', 'Town', 'AB1', 'GB') RETURNING id`,
    );
    const id = await createAccount(db.pool, 'cust@example.com', 'hash-1', 'customer', customer[0].id);
    const { rows } = await db.pool.query('SELECT role, customer_id FROM accounts WHERE id = $1', [id]);
    expect(rows).toEqual([{ role: 'customer', customer_id: customer[0].id }]);
  });

  it('refuses a second account with the same email in any letter case, with email_taken, and creates no row', async () => {
    await createAccount(db.pool, 'ann@example.com', 'hash-1', 'admin', null);
    const second = createAccount(db.pool, '  ANN@Example.COM ', 'hash-2', 'staff', null);
    await expect(second).rejects.toBeInstanceOf(AppError);
    await expect(second).rejects.toMatchObject({ status: 409, code: 'email_taken' });
    expect((await db.pool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n).toBe(1);
  });

  it('finds an account ignoring letter case and surrounding spaces, and nothing for no match', async () => {
    const id = await createAccount(db.pool, 'ann@example.com', 'hash-1', 'admin', null);
    expect(await findAccountByEmail(db.pool, '  ANN@example.com ')).toMatchObject({ id, email: 'ann@example.com' });
    expect(await findAccountByEmail(db.pool, 'bob@example.com')).toBeUndefined();
  });

  it('creates a session whose token is 43 base64url characters and stores only its SHA-256 hash', async () => {
    const id = await createAccount(db.pool, 'ann@example.com', 'hash-1', 'admin', null);
    const token = await createSession(db.pool, id);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const expected = createHash('sha256').update(token).digest('hex');
    const { rows } = await db.pool.query('SELECT token_hash, account_id FROM sessions');
    expect(rows).toEqual([{ token_hash: expected, account_id: id }]);
    const everything = JSON.stringify(
      (await db.pool.query('SELECT * FROM sessions')).rows,
    );
    expect(everything).not.toContain(token);
  });

  it('finds the account of a live session, and nothing for an unknown token', async () => {
    const id = await createAccount(db.pool, 'ann@example.com', 'hash-1', 'admin', null);
    const token = await createSession(db.pool, id);
    expect(await findSessionAccount(db.pool, token)).toMatchObject({ id, email: 'ann@example.com' });
    expect(await findSessionAccount(db.pool, 'unknown-token')).toBeUndefined();
  });

  it('gives nothing for a session that has expired', async () => {
    const id = await createAccount(db.pool, 'ann@example.com', 'hash-1', 'admin', null);
    const token = await createSession(db.pool, id);
    await db.pool.query("UPDATE sessions SET expires_at = now() - interval '1 second'");
    expect(await findSessionAccount(db.pool, token)).toBeUndefined();
  });

  it('sets a session to expire 30 days after it is created', async () => {
    const id = await createAccount(db.pool, 'ann@example.com', 'hash-1', 'admin', null);
    await createSession(db.pool, id);
    const { rows } = await db.pool.query(
      "SELECT (expires_at - created_at) = interval '30 days' AS thirty FROM sessions",
    );
    expect(rows).toEqual([{ thirty: true }]);
  });

  it('deletes the session with the matching token and does nothing for an unknown one', async () => {
    const id = await createAccount(db.pool, 'ann@example.com', 'hash-1', 'admin', null);
    const token = await createSession(db.pool, id);
    await deleteSession(db.pool, 'unknown-token');
    expect(await findSessionAccount(db.pool, token)).toMatchObject({ id });
    await deleteSession(db.pool, token);
    expect(await findSessionAccount(db.pool, token)).toBeUndefined();
    expect((await db.pool.query('SELECT count(*)::int AS n FROM sessions')).rows[0].n).toBe(0);
  });
});

describe('sign-in routes', () => {
  let app: TestApp;

  beforeEach(async () => {
    // No session of the helper: these tests count the account and session rows.
    app = await startApp({ session: false });
    await createAccount(app.db.pool, 'ann@example.com', await hashPassword('secret'), 'admin', null);
  });

  afterEach(async () => {
    await app.stop();
  });

  const postJson = (path: string, body: string, headers: Record<string, string> = {}) =>
    fetch(app.base + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body,
    });

  it('signs in through the API: 200, the body is exactly { ok: true }, and the token is only in the cookie', async () => {
    const response = await postJson('/api/sign-in', JSON.stringify({ email: 'ann@example.com', password: 'secret' }));
    expect(response.status).toBe(200);
    const cookie = response.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^session=/);
    for (const part of ['HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=2592000']) expect(cookie).toContain(part);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ ok: true });
    const token = /^session=([^;]+)/.exec(cookie)![1]!;
    expect(text).not.toContain(token);
    const { rows } = await app.db.pool.query('SELECT token_hash FROM sessions');
    expect(rows).toEqual([{ token_hash: createHash('sha256').update(token).digest('hex') }]);
  });

  it('answers the same 401 wrong_credentials for every malformed or wrong input', async () => {
    const bodies = [
      { email: 'ann@example.com', password: 'nope' },
      { email: 'bob@example.com', password: 'secret' },
      { email: '', password: 'secret' },
      { password: 'secret' },
      { email: 'a\u0000@example.com', password: 'secret' },
      { email: 'ann@example.com', password: '' },
      { email: 'ann@example.com', password: 123 },
      { email: 'ann@example.com', password: 'p'.repeat(1025) },
      { email: 'a'.repeat(250) + '@example.com', password: 'secret' },
    ];
    const texts = new Set<string>();
    for (const body of bodies) {
      const response = await postJson('/api/sign-in', JSON.stringify(body));
      expect(response.status).toBe(401);
      const text = await response.text();
      expect(JSON.parse(text).error.code).toBe('wrong_credentials');
      texts.add(text);
    }
    expect(texts.size).toBe(1);
  });

  it('shows the sign-in page with the form', async () => {
    const page = await app.get('/sign-in');
    expect(page.status).toBe(200);
    expect(page.text).toContain('<h1>Sign in</h1>');
    expect(page.text).toContain('method="post"');
    expect(page.text).toContain('action="/sign-in"');
    expect(page.text).toMatch(/<input[^>]*name="email"/);
    expect(page.text).toMatch(/<input[^>]*name="password"[^>]*type="password"|<input[^>]*type="password"[^>]*name="password"/);
  });

  it('signs in from the form: 303 to /, with the cookie; a wrong pair is a 401 page with no cookie', async () => {
    const good = await fetch(app.base + '/sign-in', {
      method: 'POST',
      headers: { origin: app.base, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'ann@example.com', password: 'secret' }),
      redirect: 'manual',
    });
    expect(good.status).toBe(303);
    expect(good.headers.get('location')).toBe('/');
    expect(good.headers.get('set-cookie')).toMatch(/^session=/);

    const bad = await fetch(app.base + '/sign-in', {
      method: 'POST',
      headers: { origin: app.base, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ email: 'ann@example.com', password: 'nope' }),
      redirect: 'manual',
    });
    expect(bad.status).toBe(401);
    expect(await bad.text()).toContain('data-code="wrong_credentials"');
    expect(bad.headers.get('set-cookie')).toBeNull();
  });

  it('signs out: 204 deletes the session and clears the cookie; with no or an unknown cookie it is still 204', async () => {
    const signIn = await postJson('/api/sign-in', JSON.stringify({ email: 'ann@example.com', password: 'secret' }));
    const token = /^session=([^;]+)/.exec(signIn.headers.get('set-cookie') ?? '')![1]!;

    const out = await postJson('/api/sign-out', '', { cookie: `session=${token}` });
    expect(out.status).toBe(204);
    expect(out.headers.get('set-cookie')).toContain('Max-Age=0');
    expect((await app.db.pool.query('SELECT count(*)::int AS n FROM sessions')).rows[0].n).toBe(0);

    const none = await postJson('/api/sign-out', '');
    expect(none.status).toBe(204);
    expect(none.headers.get('set-cookie')).toContain('Max-Age=0');

    const unknown = await postJson('/api/sign-out', '', { cookie: 'session=not-a-token' });
    expect(unknown.status).toBe(204);
    expect(unknown.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('redirects the existing pages to sign-in with no cookie', async () => {
    const page = await app.get('/');
    expect(page.status).toBe(303);
    expect(page.location).toBe('/sign-in');
    const api = await app.get('/api/products');
    expect(api.status).toBe(401);
    expect(api.json.error.code).toBe('sign_in_required');
  });
});

describe('account creation over HTTP', () => {
  let app: TestApp;
  let customer: number;

  beforeEach(async () => {
    // No session of the helper: these tests count the account rows.
    app = await startApp({ session: false });
    const { rows } = await app.db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Harbour', 'orders@harbour.example.com', '1 Quay', '', 'Town', 'AB1', 'GB') RETURNING id`,
    );
    customer = rows[0].id;
  });

  afterEach(async () => {
    await app.stop();
  });

  // A signed-in account of the given role, with its session token.
  const signedIn = async (role: 'admin' | 'staff' | 'customer') => {
    const id = await createAccount(
      app.db.pool,
      `${role}@example.com`,
      await hashPassword('secret'),
      role,
      role === 'customer' ? customer : null,
    );
    return createSession(app.db.pool, id);
  };
  const post = (body: string | unknown, token?: string) =>
    fetch(app.base + '/api/accounts', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token === undefined ? {} : { cookie: `session=${token}` }) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  const count = async () => (await app.db.pool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n as number;
  const good = (over: Record<string, unknown> = {}) => ({
    email: 'new@example.com',
    password: 'secret-pass-123',
    role: 'customer',
    customerId: customer,
    ...over,
  });

  it('lets an admin add an account: 201 with its id, email, role and customerId', async () => {
    const admin = await signedIn('admin');
    const response = await post(good({ email: ' Ann@Example.COM ', role: 'staff', customerId: undefined }), admin);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      id: expect.anything(),
      email: 'ann@example.com',
      role: 'staff',
      customerId: null,
    });
    expect(await count()).toBe(2);
  });

  it('creates an account that signs in and reads its own role from GET /api/me', async () => {
    const admin = await signedIn('admin');
    const response = await post(good({ email: ' Ann@Example.COM ' }), admin);
    const { id } = await response.json();
    const token = await createSession(app.db.pool, Number(id));
    const me = await fetch(app.base + '/api/me', { headers: { cookie: `session=${token}` } });
    expect(await me.json()).toEqual({ email: 'ann@example.com', role: 'customer', customerId: customer });
  });

  it('never logs or returns the password or its stored hash, on a 201 or a 409', async () => {
    const logs = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const admin = await signedIn('admin');
      const created = await post(good({ email: 'log@example.com' }), admin);
      const createdText = await created.text();
      const duplicate = await post(good({ email: 'LOG@example.com' }), admin);
      const duplicateText = await duplicate.text();
      expect(created.status).toBe(201);
      expect(duplicate.status).toBe(409);
      const { rows } = await app.db.pool.query("SELECT password_hash FROM accounts WHERE email = 'log@example.com'");
      const printed = JSON.stringify([logs.mock.calls, errors.mock.calls]) + createdText + duplicateText;
      expect(printed).not.toContain('secret-pass-123');
      expect(printed).not.toContain(rows[0].password_hash);
    } finally {
      logs.mockRestore();
      errors.mockRestore();
    }
  });

  it('answers 403 not_allowed to a staff or customer session and creates nothing', async () => {
    for (const role of ['staff', 'customer'] as const) {
      const token = await signedIn(role);
      const response = await post(good(), token);
      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe('not_allowed');
    }
    expect(await count()).toBe(2);
  });

  it('answers 401 sign_in_required to a request with no cookie and creates nothing', async () => {
    const response = await post(good());
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('sign_in_required');
    expect(await count()).toBe(0);
  });

  it('answers the body checks before the sign-in and admin checks', async () => {
    const staff = await signedIn('staff');
    const bodies = ['not json', '[1, 2]', JSON.stringify({ email: 'x'.repeat(110_000) })];
    const expected = [400, 400, 413];
    for (const [index, body] of bodies.entries()) {
      for (const token of [undefined, staff]) {
        const response = await post(body, token);
        expect(response.status).toBe(expected[index]);
      }
    }
    const invalid = await post({ email: '', password: 'x', role: 'owner' });
    expect(invalid.status).toBe(401);
    expect((await invalid.json()).error.code).toBe('sign_in_required');
    expect(await count()).toBe(1);
  });

  it('lets exactly one of two requests with the same new email through, and makes one row', async () => {
    const admin = await signedIn('admin');
    const [first, second] = await Promise.all([
      post(good({ email: 'race@example.com' }), admin),
      post(good({ email: 'race@example.com' }), admin),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
    const loser = first.status === 409 ? first : second;
    expect((await loser.json()).error.code).toBe('email_taken');
    expect(await count()).toBe(2);
  });

  it('answers 400 invalid_input for a customer id that is missing, unknown, or on an admin, and creates nothing', async () => {
    const admin = await signedIn('admin');
    const bad = [
      good({ customerId: null }),
      good({ customerId: 999_999 }),
      good({ role: 'admin', customerId: customer }),
    ];
    for (const body of bad) {
      const response = await post(body, admin);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('invalid_input');
    }
    expect(await count()).toBe(1);
  });

  it('refuses a customer removed between the check and the insert as 400 invalid_input, not a database error', async () => {
    await expect(createAccount(app.db.pool, 'gone@example.com', 'hash', 'customer', 999_999)).rejects.toMatchObject({
      status: 400,
      code: 'invalid_input',
    });
  });
});

describe('startup and documentation', () => {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

  it('runs the first-account bootstrap after the migrations and before the server listens', () => {
    const text = read('../src/server.ts');
    const migrated = text.indexOf('await migrate(');
    const bootstrap = text.indexOf('await ensureFirstAccount(pool, process.env);');
    expect(migrated).toBeGreaterThan(-1);
    expect(bootstrap).toBeGreaterThan(migrated);
    expect(text.indexOf('createApp(')).toBeGreaterThan(bootstrap);
  });

  it('documents the settings and the sign-in calls, and drops the no-sign-in sentence', () => {
    const readme = read('../README.md');
    expect(readme).toContain('ADMIN_EMAIL');
    expect(readme).toContain('ADMIN_PASSWORD');
    expect(readme).not.toContain('There is no sign-in yet');
    const api = read('../docs/api.md');
    expect(api).toContain('POST /api/sign-in');
    expect(api).toContain('POST /api/sign-out');
    expect(api).toMatch(/\| `wrong_credentials` \| 401 \|/);
  });

  it('lists the two calls in each Errors row that applies to every POST', () => {
    const lines = read('../docs/api.md').split('\n');
    for (const code of ['foreign_origin', 'invalid_input', 'too_large', 'internal_error', 'wrong_credentials']) {
      const row = lines.find((line) => line.startsWith(`| \`${code}\``)) ?? '';
      expect(row, code).not.toBe('');
      if (code === 'wrong_credentials') {
        expect(row).toContain('`POST /api/sign-in`');
        continue;
      }
      expect(row, code).toContain('`POST /api/sign-in`');
      expect(row, code).toContain('`POST /api/sign-out`');
    }
  });

  it('drops the sentence that says no page or API route requires a session, in both files', () => {
    for (const file of ['../README.md', '../docs/api.md']) {
      expect(read(file).toLowerCase(), file).not.toContain('no page or api route requires a session');
    }
  });

  it('names the open routes in both files', () => {
    for (const file of ['../README.md', '../docs/api.md']) {
      const text = read(file);
      for (const route of ['GET /health', 'GET /sign-in', 'POST /sign-in', 'POST /api/sign-in', 'POST /api/sign-out']) {
        expect(text, `${file}: ${route}`).toContain(route);
      }
      expect(text.toLowerCase(), file).toContain('every other route needs a session');
    }
  });

  it('names the two calls that require a session, in both files', () => {
    for (const file of ['../README.md', '../docs/api.md']) {
      expect(read(file), file).toContain('GET /api/me');
      expect(read(file), file).toContain('POST /api/accounts');
    }
  });

  it('gives the account calls their own entries and the Errors rows for the new codes', () => {
    const api = read('../docs/api.md');
    expect(api).toContain('`GET /api/me`');
    expect(api).toContain('`POST /api/accounts`');
    const lines = api.split('\n');
    const row = (code: string) => lines.find((line) => line.startsWith(`| \`${code}\``)) ?? '';
    expect(row('sign_in_required')).toMatch(/^\| `sign_in_required` \| 401 \|/);
    expect(row('not_allowed')).toMatch(/^\| `not_allowed` \| 403 \|/);
    expect(row('email_taken')).toMatch(/^\| `email_taken` \| 409 \|/);
    for (const code of ['sign_in_required', 'internal_error']) {
      expect(row(code), code).toContain('`GET /api/me`');
      expect(row(code), code).toContain('`POST /api/accounts`');
    }
    for (const code of ['not_allowed', 'email_taken', 'invalid_input', 'too_large', 'foreign_origin']) {
      expect(row(code), code).toContain('`POST /api/accounts`');
    }
  });
});

describe('admin account creation rules', () => {
  let customer: number;
  let adminId: number;

  beforeEach(async () => {
    const { rows } = await db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Harbour', 'orders@harbour.example.com', '1 Quay', '', 'Town', 'AB1', 'GB') RETURNING id`,
    );
    customer = rows[0].id;
    // An admin caller must be a stored, active admin: the add checks that inside its transaction.
    adminId = await createAccount(db.pool, 'boss@example.com', 'hash-1', 'admin', null);
  });

  // The accounts created by the tests: the fixture admin that the caller is does not count.
  const count = async () =>
    (await db.pool.query("SELECT count(*)::int AS n FROM accounts WHERE email <> 'boss@example.com'")).rows[0].n as number;
  // The caller is the signed-in account of the route: its role decides who may create.
  const caller = (role: 'admin' | 'staff' | 'customer') => ({
    id: role === 'admin' ? adminId : 0,
    email: `${role}@example.com`,
    role,
    customerId: role === 'customer' ? customer : null,
    active: true,
  });
  const body = (over: Record<string, unknown>) => ({
    email: 'new@example.com',
    password: 'secret',
    role: 'customer',
    customerId: customer,
    ...over,
  });

  it('refuses a request with no caller as 401 sign_in_required, and creates nothing', async () => {
    await expect(createAccountAs(db.pool, undefined, body({}))).rejects.toMatchObject({
      status: 401,
      code: 'sign_in_required',
    });
    expect(await count()).toBe(0);
  });

  it('refuses a staff or customer caller as 403 not_allowed, and creates nothing', async () => {
    for (const role of ['staff', 'customer'] as const) {
      await expect(createAccountAs(db.pool, caller(role), body({}))).rejects.toMatchObject({
        status: 403,
        code: 'not_allowed',
      });
    }
    expect(await count()).toBe(0);
  });

  it('refuses a missing role or one that is not admin, staff or customer, as 400 invalid_input', async () => {
    for (const role of [undefined, '', 'owner', 'Admin']) {
      await expect(createAccountAs(db.pool, caller('admin'), body({ role }))).rejects.toMatchObject({
        status: 400,
        code: 'invalid_input',
      });
    }
    expect(await count()).toBe(0);
  });

  it('refuses a customer account without a real customer id, as 400 invalid_input', async () => {
    const bad: unknown[] = [undefined, null, 0, -1, 1.5, '7', MAX_ID + 1, 999_999];
    for (const customerId of bad) {
      await expect(createAccountAs(db.pool, caller('admin'), body({ customerId }))).rejects.toMatchObject({
        status: 400,
        code: 'invalid_input',
      });
    }
    expect(await count()).toBe(0);
  });

  it('refuses any customer id on an admin or staff account, as 400 invalid_input', async () => {
    for (const role of ['admin', 'staff']) {
      for (const customerId of [customer, 0, '7']) {
        await expect(createAccountAs(db.pool, caller('admin'), body({ role, customerId }))).rejects.toMatchObject({
          status: 400,
          code: 'invalid_input',
        });
      }
    }
    expect(await count()).toBe(0);
  });

  it('refuses an email or password outside the limits, as 400 invalid_input, and creates nothing', async () => {
    const bad = [
      { email: '   ' },
      { email: 'a'.repeat(250) + '@example.com' },
      { email: 'a\u0000@example.com' },
      { password: '' },
      { password: 'p'.repeat(1025) },
    ];
    for (const over of bad) {
      await expect(createAccountAs(db.pool, caller('admin'), body(over))).rejects.toMatchObject({
        status: 400,
        code: 'invalid_input',
      });
    }
    expect(await count()).toBe(0);
  });

  it('creates an admin or staff account with no customer id, whether the field is left out or null', async () => {
    for (const role of ['admin', 'staff']) {
      const omitted = await createAccountAs(db.pool, caller('admin'), { email: `${role}-a@example.com`, password: 'secret', role });
      const nulled = await createAccountAs(db.pool, caller('admin'), {
        email: `${role}-b@example.com`,
        password: 'secret',
        role,
        customerId: null,
      });
      expect(omitted).toMatchObject({ role, customerId: null });
      expect(nulled).toMatchObject({ role, customerId: null });
    }
    const { rows } = await db.pool.query("SELECT customer_id FROM accounts WHERE email <> 'boss@example.com'");
    expect(rows.map((row) => row.customer_id)).toEqual([null, null, null, null]);
  });

  it('creates a customer account with its customer id and returns it', async () => {
    const made = await createAccountAs(db.pool, caller('admin'), body({}));
    expect(made.id).toBeDefined();
    expect(made).toMatchObject({ email: 'new@example.com', role: 'customer', customerId: customer });
    const { rows } = await db.pool.query('SELECT role, customer_id FROM accounts WHERE id = $1', [made.id]);
    expect(rows).toEqual([{ role: 'customer', customer_id: customer }]);
  });

  it('stores and returns the email trimmed and lower-cased', async () => {
    const made = await createAccountAs(db.pool, caller('admin'), body({ email: ' Ann@Example.COM ' }));
    expect(made.email).toBe('ann@example.com');
    const { rows } = await db.pool.query("SELECT email FROM accounts WHERE email <> 'boss@example.com'");
    expect(rows).toEqual([{ email: 'ann@example.com' }]);
  });
});

describe('password hashing', () => {
  it('verifies the password that was hashed and refuses another', async () => {
    const stored = await hashPassword('correct horse');
    expect(await verifyPassword('correct horse', stored)).toBe(true);
    expect(await verifyPassword('wrong horse', stored)).toBe(false);
  });

  it('gives two different hashes for the same password, because the salt is random', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });

  it('stores the scrypt parameters, the 16-byte salt and the 64-byte key', async () => {
    const stored = await hashPassword('secret');
    expect(stored.startsWith('scrypt$N=16384$r=8$p=5$')).toBe(true);
    const [scheme, n, r, p, salt, key] = stored.split('$');
    expect([scheme, n, r, p]).toEqual(['scrypt', 'N=16384', 'r=8', 'p=5']);
    expect(Buffer.from(salt!, 'base64')).toHaveLength(16);
    expect(Buffer.from(key!, 'base64')).toHaveLength(64);
  });

  it('reads the parameters from the stored string', async () => {
    const salt = randomBytes(16);
    const key = await new Promise<Buffer>((resolve, reject) =>
      scryptCallback('pw', salt, 64, { N: 1024, r: 8, p: 1 }, (error, derived) =>
        error ? reject(error) : resolve(derived),
      ),
    );
    const stored = `scrypt$N=1024$r=8$p=1$${salt.toString('base64')}$${key.toString('base64')}`;
    expect(await verifyPassword('pw', stored)).toBe(true);
    const otherSalt = randomBytes(16).toString('base64');
    expect(await verifyPassword('pw', stored.replace(salt.toString('base64'), otherSalt))).toBe(false);
  });

  it('returns false for a malformed stored string', async () => {
    expect(await verifyPassword('pw', 'not a hash')).toBe(false);
    expect(await verifyPassword('pw', 'scrypt$N=abc$r=8$p=5$AAAA$AAAA')).toBe(false);
    expect(await verifyPassword('pw', '')).toBe(false);
  });

  it('computes the dummy hash once and it is a valid stored string', async () => {
    const first = await dummyHash();
    expect(await dummyHash()).toBe(first);
    expect(first.startsWith('scrypt$N=16384$r=8$p=5$')).toBe(true);
    expect(await verifyPassword('anything', first)).toBe(false);
  });
});
