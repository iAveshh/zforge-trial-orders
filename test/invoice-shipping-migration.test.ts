import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, MIGRATIONS } from './helpers/database.js';

describe('invoice shipping migration (017)', () => {
  it('stores 750 for an invoice made before the column existed, and the column is then read back', async () => {
    const db = await createEmptyDatabase();
    const before = mkdtempSync(join(tmpdir(), 'zforge-017-'));
    try {
      // The folder as it was before 017: the first 16 migrations, copied as they are.
      for (const name of readdirSync(MIGRATIONS).filter((file) => Number(file.slice(0, 3)) <= 16)) {
        copyFileSync(join(MIGRATIONS, name), join(before, name));
      }
      expect(await migrate(db.pool, before)).toHaveLength(16);

      const customer = await db.pool.query(
        `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
         VALUES ('Test', 'test@example.com', '1 Street', '', 'Town', 'AB1', 'GB') RETURNING id`,
      );
      const order = await db.pool.query(`INSERT INTO orders (customer_id, note) VALUES ($1, '') RETURNING id`, [
        customer.rows[0].id,
      ]);
      await db.pool.query(
        `INSERT INTO invoices (number, order_id, net_cents, tax_cents, total_cents, issued_at)
         VALUES ('INV-2026-00001', $1, 3250, 500, 3750, now())`,
        [order.rows[0].id],
      );

      expect(await migrate(db.pool, MIGRATIONS)).toEqual(['017_invoice_shipping.sql']);
      const stored = await db.pool.query('SELECT shipping_cents FROM invoices WHERE number = $1', ['INV-2026-00001']);
      expect(stored.rows[0].shipping_cents).toBe(750);
      const column = await db.pool.query(
        `SELECT is_nullable, column_default FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'shipping_cents'`,
      );
      expect(column.rows[0].is_nullable).toBe('NO');
    } finally {
      rmSync(before, { recursive: true, force: true });
      await db.drop();
    }
  });
});
