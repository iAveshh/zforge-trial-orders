import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, MIGRATIONS, type TestDatabase } from './helpers/database.js';

let db: TestDatabase;
let orderId: number;
let productId: number;

beforeAll(async () => {
  db = await createEmptyDatabase();
  await migrate(db.pool, MIGRATIONS);
  const customer = await db.pool.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
     VALUES ('Test', 'agreed@example.com', '1 Street', '', 'Town', 'AB1', 'GB') RETURNING id`,
  );
  const product = await db.pool.query(
    `INSERT INTO products (code, name, price_cents, tax_rate, stock, reorder_level, weight_grams)
     VALUES ('A-1', 'Agreed', 1250, 2000, 10, 0, 100) RETURNING id`,
  );
  productId = product.rows[0].id;
  const order = await db.pool.query(`INSERT INTO orders (customer_id, note) VALUES ($1, '') RETURNING id`, [
    customer.rows[0].id,
  ]);
  orderId = order.rows[0].id;
});

afterAll(() => db.drop());

/** The SQLSTATE of the error a statement raises, or null when it succeeds. */
async function errorCode(sql: string, values: unknown[]): Promise<string | null> {
  try {
    await db.pool.query(sql, values);
    return null;
  } catch (error) {
    return (error as { code?: string }).code ?? 'unknown';
  }
}

describe('agreed prices migration', () => {
  it('adds agreed_price (boolean, not null, default false) and normal_price_cents (integer, nullable)', async () => {
    const columns = (
      await db.pool.query(
        `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'order_lines'
           AND column_name IN ('agreed_price', 'normal_price_cents')
         ORDER BY column_name`,
      )
    ).rows;
    expect(columns).toEqual([
      { column_name: 'agreed_price', data_type: 'boolean', is_nullable: 'NO', column_default: 'false' },
      { column_name: 'normal_price_cents', data_type: 'integer', is_nullable: 'YES', column_default: null },
    ]);
  });

  it('has the check order_lines_agreed_has_normal', async () => {
    const constraints = (
      await db.pool.query(`SELECT conname FROM pg_constraint WHERE conname = 'order_lines_agreed_has_normal'`)
    ).rows;
    expect(constraints).toHaveLength(1);
  });

  it('reads a line written without the new columns as not agreed, with no normal price', async () => {
    const line = await db.pool.query(
      `INSERT INTO order_lines (order_id, product_id, quantity, unit_price_cents, tax_rate)
       VALUES ($1, $2, 1, 1250, 2000) RETURNING id`,
      [orderId, productId],
    );
    const read = await db.pool.query(
      `SELECT agreed_price AS "agreedPrice", normal_price_cents AS "normalPriceCents"
       FROM order_lines WHERE id = $1`,
      [line.rows[0].id],
    );
    expect(read.rows).toEqual([{ agreedPrice: false, normalPriceCents: null }]);
  });

  it('refuses an agreed line without a normal price', async () => {
    expect(
      await errorCode(
        `INSERT INTO order_lines (order_id, product_id, quantity, unit_price_cents, tax_rate, agreed_price, normal_price_cents)
         VALUES ($1, $2, 1, 1000, 2000, true, NULL)`,
        [orderId, productId],
      ),
    ).toBe('23514');
  });
});
