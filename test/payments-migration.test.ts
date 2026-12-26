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

describe('migration 022 payments_per_invoice', () => {
  it('allows a second succeeded payment of an invoice and keeps an index on the invoice', async () => {
    copyUpTo(21);
    await migrate(db.pool, folder);
    await db.pool.query(
      `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
       VALUES ('Ada', 'ada@example.test', '1 Street', '', 'Town', 'T1 1AA', 'GB')`,
    );
    const order = await db.pool.query(
      `INSERT INTO orders (customer_id, note, status, placed_at)
       SELECT id, '', 'placed', now() FROM customers WHERE name = 'Ada' RETURNING id`,
    );
    const invoice = await db.pool.query(
      `INSERT INTO invoices (number, order_id, net_cents, tax_cents, total_cents, issued_at)
       VALUES ('INV-2026-00001', $1, 1000, 0, 1000, now()) RETURNING id`,
      [order.rows[0].id],
    );
    const pay = (amountCents: number, reference: string) =>
      db.pool.query(
        `INSERT INTO payments (invoice_id, amount_cents, status, provider_reference)
         VALUES ($1, $2, 'succeeded', $3)`,
        [invoice.rows[0].id, amountCents, reference],
      );
    await pay(400, 'pay_first');

    copyUpTo(22);
    expect(await migrate(db.pool, folder)).toEqual(['022_payments_per_invoice.sql']);

    await expect(pay(600, 'pay_second')).resolves.toBeDefined();
    expect((await db.pool.query('SELECT id FROM payments')).rows).toHaveLength(2);
    const indexes = (await db.pool.query(`SELECT indexname FROM pg_indexes WHERE tablename = 'payments'`)).rows.map(
      (row) => row.indexname,
    );
    expect(indexes).toContain('payments_invoice');
    expect(indexes).not.toContain('payments_one_success');
  });
});
