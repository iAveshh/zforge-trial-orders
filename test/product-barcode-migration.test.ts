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

const insert = (code: string, barcode: string | null) =>
  db.pool.query(
    `INSERT INTO products (code, name, price_cents, tax_rate, reorder_level, weight_grams, barcode)
     VALUES ($1, 'Item', 1, 0, 0, 0, $2)`,
    [code, barcode],
  );

describe('migration 021 product_barcode', () => {
  it('gives existing products no barcode, and keeps a barcode unique', async () => {
    copyUpTo(20);
    await migrate(db.pool, folder);
    await db.pool.query(
      `INSERT INTO products (code, name, price_cents, tax_rate, reorder_level, weight_grams)
       VALUES ('OLD-1', 'Old', 1, 0, 0, 0)`,
    );

    copyUpTo(21);
    expect(await migrate(db.pool, folder)).toEqual(['021_product_barcode.sql']);
    expect((await db.pool.query('SELECT barcode FROM products')).rows).toEqual([{ barcode: null }]);

    await insert('NONE-2', null);
    await insert('ONE', '4006381333931');
    await expect(insert('TWO', '4006381333931')).rejects.toMatchObject({
      code: '23505',
      constraint: 'products_barcode_key',
    });
  });
});
