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

describe('migration 030 product_cold', () => {
  it('gives existing products the mark not cold, and a new product not cold when it is left out', async () => {
    // Every migration below 030 is in place first, whatever numbers other changes took (025 is issue-222's).
    copyUpTo(29);
    await migrate(db.pool, folder);
    await db.pool.query(
      `INSERT INTO products (code, name, price_cents, tax_rate, reorder_level, weight_grams)
       VALUES ('OLD-1', 'Old', 1, 0, 0, 0), ('OLD-2', 'Older', 1, 0, 0, 0)`,
    );

    copyUpTo(30);
    expect(await migrate(db.pool, folder)).toEqual(['030_product_cold.sql']);
    expect((await db.pool.query('SELECT cold FROM products ORDER BY code')).rows).toEqual([
      { cold: false },
      { cold: false },
    ]);

    await db.pool.query(
      `INSERT INTO products (code, name, price_cents, tax_rate, reorder_level, weight_grams)
       VALUES ('NEW-1', 'New', 1, 0, 0, 0)`,
    );
    expect((await db.pool.query(`SELECT cold FROM products WHERE code = 'NEW-1'`)).rows).toEqual([{ cold: false }]);
  });
});
