import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, MIGRATIONS, type TestDatabase } from './helpers/database.js';

// Folders for the migration runs live in zforge-work/, which is not committed.
const WORK = fileURLToPath(new URL('../zforge-work/', import.meta.url));

let db: TestDatabase;
let folder: string;

beforeEach(async () => {
  db = await createEmptyDatabase();
  folder = join(WORK, `migration-test-${randomBytes(6).toString('hex')}`);
  mkdirSync(folder, { recursive: true });
});

afterEach(async () => {
  await db.drop();
  rmSync(folder, { recursive: true, force: true });
});

/** Copies the migrations of db/migrations whose number is at most `last` into the test folder. */
function copyUpTo(last: number): void {
  for (const name of readdirSync(MIGRATIONS)) {
    if (Number(name.slice(0, 3)) <= last) copyFileSync(join(MIGRATIONS, name), join(folder, name));
  }
}

describe('migration 020 order_source', () => {
  it('gives an existing order the source phone, and refuses any other spelling', async () => {
    copyUpTo(19);
    await migrate(db.pool, folder);
    await db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Ada', 'ada@example.test', '1 Street', '', 'Town', 'T1 1AA', 'GB')`,
    );
    await db.pool.query(
      `INSERT INTO orders (customer_id, note, status, placed_at)
       SELECT id, 'placed', 'placed', now() FROM customers WHERE name = 'Ada'`,
    );

    copyUpTo(20);
    expect(await migrate(db.pool, folder)).toEqual(['020_order_source.sql']);
    const rows = (await db.pool.query(`SELECT note, source FROM orders ORDER BY id`)).rows;
    expect(rows).toEqual([{ note: 'placed', source: 'phone' }]);

    await expect(
      db.pool.query(
        `INSERT INTO orders (customer_id, note, status, source)
         SELECT id, 'capital', 'draft', 'Phone' FROM customers WHERE name = 'Ada'`,
      ),
    ).rejects.toThrow();
  });
});
