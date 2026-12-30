import type pg from 'pg';
import { inTransaction } from '../db/pool.js';
import { AppError, conflict, invalid, notFound } from '../http/errors.js';
import { MAX_ID, readText, readWhole, type Fields } from '../http/input.js';
import { PLACED_LINES } from '../orders/reserved.js';
import { readBarcode } from './barcode.js';

export interface NewProduct {
  code: string;
  name: string;
  barcode?: string | null;
  /** Whether the product must be kept cold. Left out, it is not cold. */
  cold?: boolean;
  priceCents: number;
  taxRate: number;
  stock: number;
  reorderLevel: number;
  weightGrams: number;
  place?: string;
}

export interface Product extends Omit<NewProduct, 'place'> {
  id: number;
  /** Stock over all warehouses minus the pieces of placed orders; can be negative. */
  available: number;
  barcode: string | null;
<<<<<<< 6aa27163189c14104830f4c34a47d6b83c35cef7
  cold: boolean;
}

// The stock of a product is its count summed over all warehouses. The old per-product column is not read.
const COLUMNS = `id, code, name, barcode, cold, price_cents AS "priceCents", tax_rate AS "taxRate",
=======
  /** The storage place, such as A-03-2; the empty text when there is none. */
  place: string;
}

// The stock of a product is its count summed over all warehouses. The old per-product column is not read.
const COLUMNS = `id, code, name, barcode, place, price_cents AS "priceCents", tax_rate AS "taxRate",
>>>>>>> 3cf2dc124e8bad9c0bc85121d2276df8f4a11f2d
  coalesce((SELECT sum(ps.quantity) FROM product_stock ps WHERE ps.product_id = products.id), 0) AS stock,
  coalesce((SELECT sum(ps.quantity) FROM product_stock ps WHERE ps.product_id = products.id), 0)
    - coalesce(placed.reserved, 0) AS available,
  reorder_level AS "reorderLevel", weight_grams AS "weightGrams"`;

// The placed lines are added up once, grouped by product, not once for each product listed.
const FROM = `products LEFT JOIN (
  SELECT l.product_id, sum(l.quantity) AS reserved FROM ${PLACED_LINES} GROUP BY l.product_id
) placed ON placed.product_id = products.id`;

/** A product is low in stock when its stock is at or below a positive reorder level. */
export function isLowStock(product: Pick<Product, 'stock' | 'reorderLevel'>): boolean {
  return product.reorderLevel > 0 && product.stock <= product.reorderLevel;
}

/** The cold mark: left out means not cold; anything but true or false is refused. */
function readCold(fields: Fields): boolean {
  const value = fields.cold;
  if (value === undefined) return false;
  if (typeof value !== 'boolean') throw invalid('Cold must be true or false');
  return value;
}

export function readProduct(fields: Fields): NewProduct {
  return {
    code: readText(fields, 'code', 'Code', { max: 40 }),
    name: readText(fields, 'name', 'Name'),
    cold: readCold(fields),
    priceCents: readWhole(fields, 'priceCents', 'Price in cents', { min: 0, max: 10_000_000 }),
    taxRate: readWhole(fields, 'taxRate', 'Tax rate in basis points', { min: 0, max: 10_000 }),
    stock: readWhole(fields, 'stock', 'Stock', { min: 0, max: 1_000_000 }),
    reorderLevel: readWhole(fields, 'reorderLevel', 'Reorder level', { min: 0, max: 1_000_000 }),
    weightGrams: readWhole(fields, 'weightGrams', 'Weight in grams', { min: 0, max: 10_000_000 }),
    barcode: readBarcode(fields),
    place: readText(fields, 'place', 'Place', { max: 20, optional: true }),
  };
}

/**
 * The products whose name or code contains the text, ignoring case. An empty text returns all.
 * The order is the storage place, then the code; the order and price-list pages pass 'code' to keep the code order.
 */
export async function listProducts(pool: pg.Pool, search = '', order: 'place' | 'code' = 'place'): Promise<Product[]> {
  const filter = search ? 'WHERE strpos(lower(name), lower($1)) > 0 OR strpos(lower(code), lower($1)) > 0' : '';
  // Products with no place come last; the place is compared as bytes, so the order does not depend on the locale.
  const sort = order === 'code' ? 'ORDER BY code' : `ORDER BY place = '', place COLLATE "C", code`;
  return (await pool.query(`SELECT ${COLUMNS} FROM ${FROM} ${filter} ${sort}`, search ? [search] : [])).rows;
}

/** The number of all products. */
export async function countProducts(pool: pg.Pool): Promise<number> {
  // count(*) is a bigint; the type parser in db/pool.ts makes it a number.
  return (await pool.query('SELECT count(*) AS total FROM products')).rows[0].total;
}

/** The product with the barcode. */
export async function findByBarcode(pool: pg.Pool, barcode: string): Promise<Product> {
  const result = await pool.query(`SELECT ${COLUMNS} FROM ${FROM} WHERE barcode = $1`, [barcode]);
  if (!result.rows[0]) throw notFound('Product');
  return result.rows[0];
}

/** One warehouse's count of a product. */
export interface StockCount {
  warehouseId: number;
  name: string;
  quantity: number;
}

/** The warehouse and the counted quantity of a stock request. */
export function readStockCount(fields: Fields): { warehouseId: number; quantity: number } {
  return {
    warehouseId: readWhole(fields, 'warehouseId', 'warehouseId', { min: 1, max: MAX_ID }),
    quantity: readWhole(fields, 'quantity', 'quantity', { min: 0, max: 1_000_000 }),
  };
}

function isForeignKeyViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && Reflect.get(error, 'code') === '23503';
}

async function requireProduct(pool: pg.Pool, productId: number): Promise<void> {
  if (productId < 1 || productId > MAX_ID) throw notFound('Product');
  const result = await pool.query('SELECT 1 FROM products WHERE id = $1', [productId]);
  if (!result.rowCount) throw notFound('Product');
}

/** The count of the product in every warehouse, in warehouse id order; a warehouse with no row counts 0. */
export async function listStock(pool: pg.Pool, productId: number): Promise<StockCount[]> {
  await requireProduct(pool, productId);
  return (
    await pool.query(
      `SELECT w.id AS "warehouseId", w.name, coalesce(ps.quantity, 0) AS quantity
       FROM warehouses w LEFT JOIN product_stock ps ON ps.warehouse_id = w.id AND ps.product_id = $1
       ORDER BY w.id`,
      [productId],
    )
  ).rows;
}

/** Sets the counted quantity of a product in a warehouse, creating the row when there is none. One statement. */
export async function setStock(
  pool: pg.Pool,
  productId: number,
  warehouseId: number,
  quantity: number,
): Promise<StockCount> {
  await requireProduct(pool, productId);
  try {
    const result = await pool.query(
      `WITH counted AS (
         INSERT INTO product_stock (product_id, warehouse_id, quantity) VALUES ($1, $2, $3)
         ON CONFLICT (product_id, warehouse_id) DO UPDATE SET quantity = EXCLUDED.quantity
         RETURNING warehouse_id, quantity
       )
       SELECT c.warehouse_id AS "warehouseId", w.name, c.quantity
       FROM counted c JOIN warehouses w ON w.id = c.warehouse_id`,
      [productId, warehouseId, quantity],
    );
    return result.rows[0];
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      // The warehouse constraint is named; any other violation here means the product went away.
      if (Reflect.get(error as object, 'constraint') === 'product_stock_warehouse_id_fkey') {
        throw new AppError(404, 'not_found', 'warehouseId names no warehouse');
      }
      throw notFound('Product');
    }
    throw error;
  }
}

function isBarcodeTaken(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    Reflect.get(error, 'code') === '23505' &&
    Reflect.get(error, 'constraint') === 'products_barcode_key'
  );
}

/** Adds a product. Its stock is counted in Main; a product whose code or barcode is taken adds nothing. */
export async function addProduct(pool: pg.Pool, product: NewProduct): Promise<Product> {
  try {
    return await inTransaction(pool, async (client) => {
      const inserted = await client.query(
<<<<<<< 6aa27163189c14104830f4c34a47d6b83c35cef7
        `INSERT INTO products (code, name, price_cents, tax_rate, reorder_level, weight_grams, barcode, cold)
=======
        `INSERT INTO products (code, name, price_cents, tax_rate, reorder_level, weight_grams, barcode, place)
>>>>>>> 3cf2dc124e8bad9c0bc85121d2276df8f4a11f2d
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (code) DO NOTHING RETURNING id`,
        [
          product.code,
          product.name,
          product.priceCents,
          product.taxRate,
          product.reorderLevel,
          product.weightGrams,
          product.barcode ?? null,
<<<<<<< 6aa27163189c14104830f4c34a47d6b83c35cef7
          product.cold ?? false,
=======
          product.place ?? '',
>>>>>>> 3cf2dc124e8bad9c0bc85121d2276df8f4a11f2d
        ],
      );
      if (!inserted.rows[0]) throw conflict('code_taken', `Another product has the code ${product.code}`);
      const productId: number = inserted.rows[0].id;

      const main = await client.query(`SELECT id FROM warehouses WHERE lower(name) = 'main'`);
      if (!main.rows[0]) throw new Error('There is no warehouse named Main');
      await client.query('INSERT INTO product_stock (product_id, warehouse_id, quantity) VALUES ($1, $2, $3)', [
        productId,
        main.rows[0].id,
        product.stock,
      ]);
      // Read after the Main row exists, so the answer shows the stock that was entered.
      return (await client.query(`SELECT ${COLUMNS} FROM ${FROM} WHERE id = $1`, [productId])).rows[0];
    });
  } catch (error) {
    if (isBarcodeTaken(error)) throw conflict('barcode_taken', `Another product has the barcode ${product.barcode}`);
    throw error;
  }
}
