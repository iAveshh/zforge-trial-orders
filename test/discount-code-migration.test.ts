import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, MIGRATIONS, type TestDatabase } from './helpers/database.js';

// Folders for the migration runs live in zforge-work/, which is not committed.
const WORK = fileURLToPath(new URL('../zforge-work/', import.meta.url));

/** Copies the migrations of db/migrations whose number is at most `last` into the folder. */
function copyUpTo(folder: string, last: number): void {
  for (const name of readdirSync(MIGRATIONS)) {
    if (Number(name.slice(0, 3)) <= last) copyFileSync(join(MIGRATIONS, name), join(folder, name));
  }
}

describe('migration 017 discount code', () => {
  let db: TestDatabase;
  let folder: string;

  beforeEach(async () => {
    db = await createEmptyDatabase();
    folder = join(WORK, `discount-code-migration-test-${randomBytes(6).toString('hex')}`);
    mkdirSync(folder, { recursive: true });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(async () => {
    await db.drop();
    rmSync(folder, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  it('adds a discount_code column that is null for an order made before the migration', async () => {
    copyUpTo(folder, 16);
    await migrate(db.pool, folder);
    await db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Test', 'before@example.com', '1 Street', '', 'Town', 'AB1', 'GB')`,
    );
    await db.pool.query(
      `INSERT INTO orders (customer_id, note) SELECT id, '' FROM customers WHERE email = 'before@example.com'`,
    );

    copyFileSync(join(MIGRATIONS, '017_discount_code.sql'), join(folder, '017_discount_code.sql'));
    expect(await migrate(db.pool, folder)).toEqual(['017_discount_code.sql']);

    const { rows } = await db.pool.query('SELECT discount_code AS "discountCode" FROM orders');
    expect(rows).toEqual([{ discountCode: null }]);
  });
});
