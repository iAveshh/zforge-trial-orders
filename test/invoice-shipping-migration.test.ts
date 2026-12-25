import { copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, MIGRATIONS } from './helpers/database.js';

describe('invoice shipping migration (018)', () => {
  it('stores 750 for an invoice made before the column existed, and the column is then read back', async () => {
    const db = await createEmptyDatabase();
    const before = mkdtempSync(join(tmpdir(), 'zforge-018-'));
    try {
      // The folder as it was before 018: the first 17 migrations, copied as they are.
      for (const name of readdirSync(MIGRATIONS).filter((file) => Number(file.slice(0, 3)) <= 17)) {
        copyFileSync(join(MIGRATIONS, name), join(before, name));
      }
      expect(await migrate(db.pool, before)).toHaveLength(17);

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

      // An invoice made under the heavy rate: goods 1000 and 1500 shipping in the net.
      const product = await db.pool.query(
        `INSERT INTO products (code, name, price_cents, tax_rate, weight_grams, reorder_level)
         VALUES ('T-1', 'Test', 1000, 0, 30001, 0) RETURNING id`,
      );
      const heavy = await db.pool.query(`INSERT INTO orders (customer_id, note) VALUES ($1, '') RETURNING id`, [
        customer.rows[0].id,
      ]);
      await db.pool.query(
        `INSERT INTO order_lines (order_id, product_id, quantity, unit_price_cents, tax_rate) VALUES ($1, $2, 1, 1000, 0)`,
        [heavy.rows[0].id, product.rows[0].id],
      );
      await db.pool.query(
        `INSERT INTO invoices (number, order_id, net_cents, tax_cents, total_cents, issued_at)
         VALUES ('INV-2026-00002', $1, 2500, 0, 2500, now())`,
        [heavy.rows[0].id],
      );

      expect(await migrate(db.pool, MIGRATIONS)).toContain('018_invoice_shipping.sql');
      const stored = await db.pool.query('SELECT shipping_cents FROM invoices WHERE number = $1', ['INV-2026-00001']);
      expect(stored.rows[0].shipping_cents).toBe(750);
      const kept = await db.pool.query('SELECT shipping_cents FROM invoices WHERE number = $1', ['INV-2026-00002']);
      expect(kept.rows[0].shipping_cents).toBe(1500);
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
