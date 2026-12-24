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
  folder = join(WORK, `condition-migration-test-${randomBytes(6).toString('hex')}`);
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

describe('migration 013 return_condition', () => {
  it('renames returns.state to condition, keeps each return value, and records the migration', async () => {
    copyUpTo(11);
    await migrate(db.pool, folder);

    // An order with a shipment and two returns, written with the old column.
    const customer = await db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Test', 'test@example.com', '1 Street', '', 'Town', 'AB1', 'GB') RETURNING id`,
    );
    const product = await db.pool.query(
      `INSERT INTO products (code, name, price_cents, tax_rate, stock, reorder_level, weight_grams)
       VALUES ('C-1', 'Condition', 333, 2000, 10, 0, 100) RETURNING id`,
    );
    const order = await db.pool.query(`INSERT INTO orders (customer_id, note) VALUES ($1, '') RETURNING id`, [
      customer.rows[0].id,
    ]);
    const orderId = order.rows[0].id;
    await db.pool.query(
      `INSERT INTO order_lines (order_id, product_id, quantity, unit_price_cents, tax_rate)
       VALUES ($1, $2, 3, 333, 2000)`,
      [orderId, product.rows[0].id],
    );
    await db.pool.query(`INSERT INTO shipments (order_id, carrier, tracking_code) VALUES ($1, 'Post', 'T-1')`, [orderId]);
    await db.pool.query(`INSERT INTO returns (order_id, state) VALUES ($1, 'unopened'), ($1, 'damaged')`, [orderId]);

    copyFileSync(join(MIGRATIONS, '013_return_condition.sql'), join(folder, '013_return_condition.sql'));
    expect(await migrate(db.pool, folder)).toEqual(['013_return_condition.sql']);

    const conditions = (await db.pool.query('SELECT condition FROM returns ORDER BY id')).rows;
    expect(conditions).toEqual([{ condition: 'unopened' }, { condition: 'damaged' }]);

    const columns = (
      await db.pool.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'returns' AND column_name IN ('condition', 'state')`,
      )
    ).rows.map((row) => row.column_name as string);
    expect(columns).toEqual(['condition']);

    const recorded = await db.pool.query(
      `SELECT count(*)::int AS n FROM schema_migrations WHERE name = '013_return_condition.sql'`,
    );
    expect(recorded.rows[0].n).toBe(1);
  });
});
