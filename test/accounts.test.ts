import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dummyHash, hashPassword, verifyPassword } from '../src/accounts/passwords.js';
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
    expect(cols.map((c) => c.column_name)).toEqual(['id', 'email', 'password_hash', 'created_at']);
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
      `INSERT INTO accounts (email, password_hash) VALUES ('a@example.com', 'x') RETURNING id`,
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
