import { randomBytes } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createEmptyDatabase, MIGRATIONS, type TestDatabase } from './helpers/database.js';

// Folders for the migration runs live in zforge-work/, which is not committed.
const WORK = fileURLToPath(new URL('../zforge-work/', import.meta.url));

// The rollback in "Risks and rollback" of the spec, verbatim.
const ROLLBACK_SQL = `
  BEGIN;
  UPDATE products SET stock = coalesce(
    (SELECT ps.quantity FROM product_stock ps JOIN warehouses w ON w.id = ps.warehouse_id
     WHERE ps.product_id = products.id AND lower(w.name) = 'main'), 0);
  ALTER TABLE products ALTER COLUMN stock DROP DEFAULT;
  DROP TABLE product_stock;
  DELETE FROM schema_migrations WHERE name = '009_product_stock.sql';
  COMMIT;
`;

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

/** Two products with stock, and a second warehouse. Run before migration 009. */
async function seedBeforeStock(): Promise<void> {
  await db.pool.query(
    `INSERT INTO products (code, name, price_cents, tax_rate, stock, reorder_level, weight_grams)
     VALUES ('A-1', 'Alpha', 100, 2000, 5, 0, 0), ('B-1', 'Beta', 200, 2000, 7, 0, 0)`,
  );
  await db.pool.query(`INSERT INTO warehouses (name, city) VALUES ('North', 'Eastford')`);
}

const tableOf = async (name: string) =>
  (await db.pool.query('SELECT to_regclass($1) AS table', [name])).rows[0].table as string | null;

const productColumns = async () =>
  (
    await db.pool.query(
      `SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'products' ORDER BY column_name`,
    )
  ).rows;

describe('migration 009 product_stock', () => {
  it('refuses to run, and creates nothing, when no warehouse is named Main', async () => {
    copyUpTo(8);
    await migrate(db.pool, folder);
    await seedBeforeStock();
    await db.pool.query(`UPDATE warehouses SET name = 'Old' WHERE lower(name) = 'main'`);

    copyUpTo(9);
    await expect(migrate(db.pool, folder)).rejects.toThrow(/009_product_stock\.sql/);
    expect(await tableOf('product_stock')).toBeNull();
  });

  it('gives each product its stock in Main, and no stock in another warehouse', async () => {
    copyUpTo(8);
    await migrate(db.pool, folder);
    await seedBeforeStock();

    copyUpTo(9);
    expect(await migrate(db.pool, folder)).toEqual(['009_product_stock.sql']);
    const rows = (
      await db.pool.query(
        `SELECT p.code, ps.quantity, w.name FROM product_stock ps
         JOIN products p ON p.id = ps.product_id JOIN warehouses w ON w.id = ps.warehouse_id
         ORDER BY p.code, w.id`,
      )
    ).rows;
    expect(rows).toEqual([
      { code: 'A-1', quantity: 5, name: 'Main' },
      { code: 'B-1', quantity: 7, name: 'Main' },
    ]);
    const stock = (await db.pool.query('SELECT code, stock FROM products ORDER BY code')).rows;
    expect(stock).toEqual([
      { code: 'A-1', stock: 5 },
      { code: 'B-1', stock: 7 },
    ]);
  });

  it('rollback SQL restores products.stock from Main, and the previous schema and code start again', async () => {
    copyUpTo(8);
    await migrate(db.pool, folder);
    await seedBeforeStock();
    const columnsBefore = await productColumns();

    copyUpTo(9);
    await migrate(db.pool, folder);
    // A count in another warehouse is lost by the rollback, as the spec accepts; Main is kept.
    await db.pool.query(
      `INSERT INTO product_stock (product_id, warehouse_id, quantity)
       SELECT id, (SELECT id FROM warehouses WHERE name = 'North'), 3 FROM products WHERE code = 'A-1'`,
    );

    await db.pool.query(ROLLBACK_SQL);
    expect((await db.pool.query('SELECT code, stock FROM products ORDER BY code')).rows).toEqual([
      { code: 'A-1', stock: 5 },
      { code: 'B-1', stock: 7 },
    ]);
    expect(await tableOf('product_stock')).toBeNull();
    expect((await db.pool.query(`SELECT count(*)::int AS n FROM schema_migrations WHERE name = '009_product_stock.sql'`)).rows[0].n).toBe(0);
    expect(await productColumns()).toEqual(columnsBefore);

    // The previous code has the folder without 009; it must start with the schema it had.
    rmSync(join(folder, '009_product_stock.sql'));
    expect(await migrate(db.pool, folder)).toEqual([]);
  });
});
