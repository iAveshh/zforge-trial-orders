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

const insertWithoutHours = (name: string) =>
  db.pool.query(`INSERT INTO warehouses (name, city) VALUES ($1, 'Town')`, [name]);

describe('migration 032 warehouse_hours', () => {
  it('gives existing warehouses, and inserts that do not name it, empty opening hours', async () => {
    copyUpTo(31);
    await migrate(db.pool, folder);
    await insertWithoutHours('Before');

    copyUpTo(32);
    expect(await migrate(db.pool, folder)).toEqual(['032_warehouse_hours.sql']);
    await insertWithoutHours('After');

    // Main is the warehouse that migration 007 seeds; only the two named here are checked.
    const rows = (
      await db.pool.query(`SELECT name, hours FROM warehouses WHERE name IN ('Before', 'After') ORDER BY id`)
    ).rows;
    expect(rows).toEqual([
      { name: 'Before', hours: '' },
      { name: 'After', hours: '' },
    ]);
    await expect(db.pool.query('UPDATE warehouses SET hours = NULL')).rejects.toThrow();
  });
});
