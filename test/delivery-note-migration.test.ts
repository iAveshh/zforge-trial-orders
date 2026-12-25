import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { getOrder } from '../src/orders/store.js';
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

/** A customer and one placed order, as they were before migration 019. */
async function seedPlacedOrder(): Promise<number> {
  await db.pool.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
     VALUES ('Ada', 'ada@example.test', '1 Street', '', 'Town', 'T1 1AA', 'GB')`,
  );
  const result = await db.pool.query(
    `INSERT INTO orders (customer_id, note, status, placed_at)
     SELECT id, 'placed', 'placed', now() FROM customers WHERE name = 'Ada' RETURNING id`,
  );
  return result.rows[0].id;
}

describe('migration 019 delivery_note', () => {
  it('adds a nullable delivery_note column of at most 200 characters, and leaves existing orders null', async () => {
    copyUpTo(18);
    await migrate(db.pool, folder);
    const orderId = await seedPlacedOrder();

    copyUpTo(19);
    expect(await migrate(db.pool, folder)).toEqual(['019_delivery_note.sql']);

    const column = (
      await db.pool.query(
        `SELECT column_name, is_nullable FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'delivery_note'`,
      )
    ).rows[0];
    expect(column).toEqual({ column_name: 'delivery_note', is_nullable: 'YES' });

    const existing = (await db.pool.query('SELECT delivery_note FROM orders WHERE id = $1', [orderId])).rows[0];
    expect(existing).toEqual({ delivery_note: null });

    // The code reads the newest tables, so the later migrations run before it.
    copyUpTo(Infinity);
    await migrate(db.pool, folder);
    expect((await getOrder(db.pool, orderId)).deliveryNote).toBeNull();
  });

  it('refuses a delivery note of 201 characters and accepts one of 200', async () => {
    copyUpTo(19);
    await migrate(db.pool, folder);
    const orderId = await seedPlacedOrder();

    await expect(
      db.pool.query('UPDATE orders SET delivery_note = $2 WHERE id = $1', [orderId, 'x'.repeat(201)]),
    ).rejects.toThrow();
    await db.pool.query('UPDATE orders SET delivery_note = $2 WHERE id = $1', [orderId, 'x'.repeat(200)]);
    const stored = (await db.pool.query('SELECT delivery_note FROM orders WHERE id = $1', [orderId])).rows[0];
    expect(stored.delivery_note).toHaveLength(200);
  });
});
