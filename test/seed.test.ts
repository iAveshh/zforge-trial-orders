import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seed } from '../src/seed.js';
import { createTestDatabase, type TestDatabase } from './helpers/database.js';

let db: TestDatabase;
beforeAll(async () => {
  db = await createTestDatabase();
});
afterAll(() => db.drop());

const contents = async () =>
  (
    await db.pool.query(
      `SELECT (SELECT count(*) FROM products) AS products, (SELECT count(*) FROM customers) AS customers,
         (SELECT count(*) FROM orders) AS orders, (SELECT count(*) FROM order_lines) AS lines,
         (SELECT sum(quantity) FROM product_stock) AS stock`,
    )
  ).rows[0];

describe('seed', () => {
  it('adds made-up data once, however often it runs', async () => {
    await seed(db.pool);
    const first = await contents();
    expect(first).toMatchObject({ products: 6, customers: 3, orders: 3 });
    await seed(db.pool);
    expect(await contents()).toEqual(first);
    const emails = (await db.pool.query('SELECT email FROM customers')).rows;
    expect(emails.every(({ email }) => /@([a-z]+\.)?example\.com$/.test(email))).toBe(true);
  });
});
