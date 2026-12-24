import type pg from 'pg';
import { describe, expect, it } from 'vitest';
import { createTestDatabase } from './helpers/database.js';

/** A customer and an order, inserted with SQL so that the outbox is tested on its own. */
async function insertOrder(pool: pg.Pool): Promise<number> {
  const customer = await pool.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
     VALUES ('Harbour Hardware', 'orders@harbour.example.com', '1 Quay Street', '', 'Portmouth', 'PM1 2AB', 'United Kingdom')
     RETURNING id`,
  );
  const order = await pool.query(`INSERT INTO orders (customer_id, note) VALUES ($1, '') RETURNING id`, [
    customer.rows[0].id,
  ]);
  return order.rows[0].id;
}

describe('the e-mail outbox table', () => {
  it('stores a new e-mail as waiting and refuses any other status', async () => {
    const db = await createTestDatabase();
    try {
      const orderId = await insertOrder(db.pool);
      const inserted = await db.pool.query(
        `INSERT INTO emails (order_id, to_address, subject, body) VALUES ($1, 'orders@harbour.example.com', 's', 'b')
         RETURNING status`,
        [orderId],
      );
      expect(inserted.rows[0].status).toBe('waiting');

      await expect(
        db.pool.query(
          `INSERT INTO emails (order_id, to_address, subject, body, status) VALUES ($1, 'x', 's', 'b', 'sent')`,
          [orderId],
        ),
      ).rejects.toThrow(/check constraint/);
    } finally {
      await db.drop();
    }
  });
});
