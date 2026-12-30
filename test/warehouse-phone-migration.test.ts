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

const insertWithoutPhone = (name: string) =>
  db.pool.query(`INSERT INTO warehouses (name, city) VALUES ($1, 'Town')`, [name]);

describe('migration 025 warehouse_phone', () => {
  it('gives existing warehouses, and inserts that do not name it, an empty phone', async () => {
    copyUpTo(23);
    await migrate(db.pool, folder);
    await insertWithoutPhone('Before');

    copyUpTo(25);
    expect(await migrate(db.pool, folder)).toEqual(['025_warehouse_phone.sql']);
    await insertWithoutPhone('After');

    // Main is the warehouse that migration 007 seeds; only the two named here are checked.
    const rows = (
      await db.pool.query(`SELECT name, phone FROM warehouses WHERE name IN ('Before', 'After') ORDER BY id`)
    ).rows;
    expect(rows).toEqual([
      { name: 'Before', phone: '' },
      { name: 'After', phone: '' },
    ]);
    await expect(db.pool.query('UPDATE warehouses SET phone = NULL')).rejects.toThrow();
  });
});
