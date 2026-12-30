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

const insertWithoutNote = (name: string) =>
  db.pool.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
     VALUES ($1, 'ada@example.test', '1 Street', '', 'Town', 'T1 1AA', 'GB')`,
    [name],
  );

describe('migration 031 customer_note', () => {
  it('gives existing customers, and inserts that do not name it, an empty note', async () => {
    // 030 is the last migration before the note; the numbers 024, 027, 028 and 029 are not used.
    copyUpTo(30);
    await migrate(db.pool, folder);
    await insertWithoutNote('Before');

    copyUpTo(31);
    expect(await migrate(db.pool, folder)).toEqual(['031_customer_note.sql']);
    await insertWithoutNote('After');

    const rows = (await db.pool.query('SELECT name, note FROM customers ORDER BY id')).rows;
    expect(rows).toEqual([
      { name: 'Before', note: '' },
      { name: 'After', note: '' },
    ]);
    await expect(db.pool.query('UPDATE customers SET note = NULL')).rejects.toThrow();
  });
});
