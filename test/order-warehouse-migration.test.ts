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

/** A customer, a placed order and a draft order. Run before migration 012. */
async function seedOrders(): Promise<void> {
  await db.pool.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
     VALUES ('Ada', 'ada@example.test', '1 Street', '', 'Town', 'T1 1AA', 'GB')`,
  );
  await db.pool.query(
    `INSERT INTO orders (customer_id, note, status, placed_at)
     SELECT id, 'placed', 'placed', now() FROM customers WHERE name = 'Ada'`,
  );
  await db.pool.query(
    `INSERT INTO orders (customer_id, note, status)
     SELECT id, 'draft', 'draft' FROM customers WHERE name = 'Ada'`,
  );
}

const warehouseColumn = async () =>
  (
    await db.pool.query(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'warehouse_id'`,
    )
  ).rows[0] as { column_name: string } | undefined;

describe('migration 012 order_warehouse', () => {
  it('refuses to run, and adds no column, when no warehouse is named Main', async () => {
    copyUpTo(11);
    await migrate(db.pool, folder);
    await seedOrders();
    await db.pool.query(`UPDATE warehouses SET name = 'Old' WHERE lower(name) = 'main'`);

    copyUpTo(12);
    await expect(migrate(db.pool, folder)).rejects.toThrow(/012_order_warehouse\.sql/);
    expect(await warehouseColumn()).toBeUndefined();
  });

  it('gives each placed order Main, and leaves the drafts without a warehouse', async () => {
    copyUpTo(11);
    await migrate(db.pool, folder);
    await seedOrders();

    copyUpTo(12);
    expect(await migrate(db.pool, folder)).toEqual(['012_order_warehouse.sql']);
    const rows = (
      await db.pool.query(
        `SELECT o.note, o.warehouse_id, w.name FROM orders o LEFT JOIN warehouses w ON w.id = o.warehouse_id
         ORDER BY o.id`,
      )
    ).rows;
    expect(rows).toEqual([
      { note: 'placed', warehouse_id: expect.any(Number), name: 'Main' },
      { note: 'draft', warehouse_id: null, name: null },
    ]);
  });
});
