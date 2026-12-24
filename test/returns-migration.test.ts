import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, MIGRATIONS, type TestDatabase } from './helpers/database.js';

let db: TestDatabase;
let orderLineId: number;
let orderId: number;

beforeAll(async () => {
  db = await createEmptyDatabase();
  await migrate(db.pool, MIGRATIONS);
  const customer = await db.pool.query(
    `INSERT INTO customers (name, email, address_line1, address_line2, city, postcode, country)
     VALUES ('Test', 'test@example.com', '1 Street', '', 'Town', 'AB1', 'GB') RETURNING id`,
  );
  const product = await db.pool.query(
    `INSERT INTO products (code, name, price_cents, tax_rate, stock, reorder_level, weight_grams)
     VALUES ('R-1', 'Returnable', 333, 2000, 10, 0, 100) RETURNING id`,
  );
  const order = await db.pool.query(`INSERT INTO orders (customer_id, note) VALUES ($1, '') RETURNING id`, [
    customer.rows[0].id,
  ]);
  orderId = order.rows[0].id;
  const line = await db.pool.query(
    `INSERT INTO order_lines (order_id, product_id, quantity, unit_price_cents, tax_rate)
     VALUES ($1, $2, 3, 333, 2000) RETURNING id`,
    [orderId, product.rows[0].id],
  );
  orderLineId = line.rows[0].id;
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

describe('returns migration', () => {
  it('creates the returns and return_lines tables', async () => {
    const tables = (
      await db.pool.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename LIKE 'return%'")
    ).rows.map((row) => row.tablename as string);
    expect(tables.sort()).toEqual(['return_lines', 'returns']);
  });

  it('has the column condition on returns, and no column state (AC3)', async () => {
    const columns = (
      await db.pool.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'returns' AND column_name IN ('condition', 'state')`,
      )
    ).rows.map((row) => row.column_name as string);
    expect(columns).toEqual(['condition']);
  });

  it('accepts an unopened and a damaged return', async () => {
    expect(
      await errorCode(`INSERT INTO returns (order_id, condition) VALUES ($1, 'unopened')`, [orderId]),
    ).toBeNull();
    expect(
      await errorCode(`INSERT INTO returns (order_id, condition) VALUES ($1, 'damaged')`, [orderId]),
    ).toBeNull();
  });

  it('refuses a state other than unopened or damaged', async () => {
    expect(await errorCode(`INSERT INTO returns (order_id, condition) VALUES ($1, 'lost')`, [orderId])).toBe('23514');
  });

  it('refuses a return line with a quantity of zero', async () => {
    const ret = await db.pool.query(`INSERT INTO returns (order_id, condition) VALUES ($1, 'unopened') RETURNING id`, [
      orderId,
    ]);
    expect(
      await errorCode(`INSERT INTO return_lines (return_id, order_line_id, quantity) VALUES ($1, $2, 0)`, [
        ret.rows[0].id,
        orderLineId,
      ]),
    ).toBe('23514');
  });

  it('refuses a return line whose return does not exist', async () => {
    expect(
      await errorCode(`INSERT INTO return_lines (return_id, order_line_id, quantity) VALUES (999999, $1, 1)`, [
        orderLineId,
      ]),
    ).toBe('23503');
  });

  it('adds nullable refunded_at, refund_cents and refund_reference to returns', async () => {
    const columns = (
      await db.pool.query(
        `SELECT column_name, is_nullable FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = 'returns'
           AND column_name IN ('refunded_at', 'refund_cents', 'refund_reference')
         ORDER BY column_name`,
      )
    ).rows;
    expect(columns).toEqual([
      { column_name: 'refund_cents', is_nullable: 'YES' },
      { column_name: 'refund_reference', is_nullable: 'YES' },
      { column_name: 'refunded_at', is_nullable: 'YES' },
    ]);
    const ret = await db.pool.query(`INSERT INTO returns (order_id, condition) VALUES ($1, 'damaged') RETURNING id`, [
      orderId,
    ]);
    const stored = await db.pool.query(
      'SELECT refunded_at, refund_cents, refund_reference FROM returns WHERE id = $1',
      [ret.rows[0].id],
    );
    expect(stored.rows[0]).toEqual({ refunded_at: null, refund_cents: null, refund_reference: null });
  });

  it('refuses a return line whose order line does not exist', async () => {
    const ret = await db.pool.query(`INSERT INTO returns (order_id, condition) VALUES ($1, 'damaged') RETURNING id`, [
      orderId,
    ]);
    expect(
      await errorCode(`INSERT INTO return_lines (return_id, order_line_id, quantity) VALUES ($1, 999999, 1)`, [
        ret.rows[0].id,
      ]),
    ).toBe('23503');
  });
});
