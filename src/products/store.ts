import type pg from 'pg';
import { conflict } from '../http/errors.js';
import { readText, readWhole, type Fields } from '../http/input.js';

export interface NewProduct {
  code: string;
  name: string;
  priceCents: number;
  taxRate: number;
  stock: number;
  reorderLevel: number;
  weightGrams: number;
}

export interface Product extends NewProduct {
  id: number;
}

const COLUMNS = `id, code, name, price_cents AS "priceCents", tax_rate AS "taxRate", stock,
  reorder_level AS "reorderLevel", weight_grams AS "weightGrams"`;

/** A product is low in stock when its stock is at or below a positive reorder level. */
export function isLowStock(product: Pick<Product, 'stock' | 'reorderLevel'>): boolean {
  return product.reorderLevel > 0 && product.stock <= product.reorderLevel;
}

export function readProduct(fields: Fields): NewProduct {
  return {
    code: readText(fields, 'code', 'Code', { max: 40 }),
    name: readText(fields, 'name', 'Name'),
    priceCents: readWhole(fields, 'priceCents', 'Price in cents', { min: 0, max: 10_000_000 }),
    taxRate: readWhole(fields, 'taxRate', 'Tax rate in basis points', { min: 0, max: 10_000 }),
    stock: readWhole(fields, 'stock', 'Stock', { min: 0, max: 1_000_000 }),
    reorderLevel: readWhole(fields, 'reorderLevel', 'Reorder level', { min: 0, max: 1_000_000 }),
    weightGrams: readWhole(fields, 'weightGrams', 'Weight in grams', { min: 0, max: 10_000_000 }),
  };
}

/** The products whose name or code contains the text, ignoring case. An empty text returns all. */
export async function listProducts(pool: pg.Pool, search = ''): Promise<Product[]> {
  const filter = search ? 'WHERE strpos(lower(name), lower($1)) > 0 OR strpos(lower(code), lower($1)) > 0' : '';
  return (await pool.query(`SELECT ${COLUMNS} FROM products ${filter} ORDER BY code`, search ? [search] : [])).rows;
}

export async function addProduct(pool: pg.Pool, product: NewProduct): Promise<Product> {
  const result = await pool.query(
    `INSERT INTO products (code, name, price_cents, tax_rate, stock, reorder_level, weight_grams)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (code) DO NOTHING RETURNING ${COLUMNS}`,
    [
      product.code,
      product.name,
      product.priceCents,
      product.taxRate,
      product.stock,
      product.reorderLevel,
      product.weightGrams,
    ],
  );
  if (!result.rows[0]) throw conflict('code_taken', `Another product has the code ${product.code}`);
  return result.rows[0];
}
