import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signIn } from '../src/accounts/service.js';
import { hashPassword } from '../src/accounts/passwords.js';
import { findAccountByEmail } from '../src/accounts/store.js';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, createTestDatabase, MIGRATIONS, type TestDatabase } from './helpers/database.js';

// Folders for the migration runs live in zforge-work/, which is not committed.
const WORK = fileURLToPath(new URL('../zforge-work/', import.meta.url));

/** Copies the migrations of db/migrations whose number is at most `last` into the folder. */
function copyUpTo(folder: string, last: number): void {
  for (const name of readdirSync(MIGRATIONS)) {
    if (Number(name.slice(0, 3)) <= last) copyFileSync(join(MIGRATIONS, name), join(folder, name));
  }
}

describe('migration 015 account roles', () => {
  let db: TestDatabase;
  let folder: string;

  beforeEach(async () => {
    db = await createEmptyDatabase();
    folder = join(WORK, `account-roles-migration-test-${randomBytes(6).toString('hex')}`);
    mkdirSync(folder, { recursive: true });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(async () => {
    await db.drop();
    rmSync(folder, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('makes an account that existed before migration 016 active', async () => {
    copyUpTo(folder, 15);
    await migrate(db.pool, folder);
    await db.pool.query(
      `INSERT INTO accounts (email, password_hash, role) VALUES ('old@example.com', 'x', 'admin')`,
    );

    copyFileSync(join(MIGRATIONS, '016_account_active.sql'), join(folder, '016_account_active.sql'));
    expect(await migrate(db.pool, folder)).toEqual(['016_account_active.sql']);

    const { rows } = await db.pool.query("SELECT active FROM accounts WHERE email = 'old@example.com'");
    expect(rows).toEqual([{ active: true }]);
  });

  it('gives an account that existed before the migration the role admin, and it can still sign in', async () => {
    copyUpTo(folder, 14);
    await migrate(db.pool, folder);
    const hash = await hashPassword('secret');
    await db.pool.query('INSERT INTO accounts (email, password_hash) VALUES ($1, $2)', ['ann@example.com', hash]);

    copyFileSync(join(MIGRATIONS, '015_account_roles.sql'), join(folder, '015_account_roles.sql'));
    expect(await migrate(db.pool, folder)).toEqual(['015_account_roles.sql']);

    copyFileSync(join(MIGRATIONS, '016_account_active.sql'), join(folder, '016_account_active.sql'));
    expect(await migrate(db.pool, folder)).toEqual(['016_account_active.sql']);

    const { rows } = await db.pool.query('SELECT role, customer_id FROM accounts');
    expect(rows).toEqual([{ role: 'admin', customer_id: null }]);
    expect(await findAccountByEmail(db.pool, 'ann@example.com')).toMatchObject({ email: 'ann@example.com' });
    expect(await signIn(db.pool, 'ann@example.com', 'secret')).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});

describe('account role rules in the database', () => {
  let db: TestDatabase;
  let customers = 0;

  beforeEach(async () => {
    db = await createTestDatabase();
  });

  afterEach(async () => {
    await db.drop();
  });

  const customer = async (): Promise<number> => {
    customers += 1;
    const { rows } = await db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Test', $1, '1 Street', '', 'Town', 'AB1', 'GB') RETURNING id`,
      [`customer-${customers}@example.com`],
    );
    return rows[0].id as number;
  };

  const insert = (email: string, role: string | null, customerId: number | null) =>
    role === null
      ? db.pool.query('INSERT INTO accounts (email, password_hash, customer_id) VALUES ($1, $2, $3)', [email, 'x', customerId])
      : db.pool.query('INSERT INTO accounts (email, password_hash, role, customer_id) VALUES ($1, $2, $3, $4)', [
          email,
          'x',
          role,
          customerId,
        ]);

  const count = async () => (await db.pool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n as number;

  it('refuses a customer account with no customer_id', async () => {
    await expect(insert('c@example.com', 'customer', null)).rejects.toThrow();
    expect(await count()).toBe(0);
  });

  it('refuses an admin or staff account that names a customer', async () => {
    const id = await customer();
    await expect(insert('a@example.com', 'admin', id)).rejects.toThrow();
    await expect(insert('s@example.com', 'staff', id)).rejects.toThrow();
    expect(await count()).toBe(0);
  });

  it('accepts a customer account with a real customer_id', async () => {
    const id = await customer();
    await insert('c@example.com', 'customer', id);
    const { rows } = await db.pool.query('SELECT role, customer_id FROM accounts');
    expect(rows).toEqual([{ role: 'customer', customer_id: id }]);
  });

  it('refuses a role other than admin, staff or customer', async () => {
    await expect(insert('o@example.com', 'owner', null)).rejects.toThrow();
    expect(await count()).toBe(0);
  });

  it('refuses an insert with no role, because there is no default', async () => {
    await expect(db.pool.query('INSERT INTO accounts (email, password_hash) VALUES ($1, $2)', ['n@example.com', 'x'])).rejects.toThrow();
    expect(await count()).toBe(0);
  });
});
