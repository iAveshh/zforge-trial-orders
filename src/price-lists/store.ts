import type pg from 'pg';
import { conflict, notFound } from '../http/errors.js';
import { MAX_ID, readText, readWhole, type Fields } from '../http/input.js';

export interface PriceListPrice {
  productId: number;
  priceCents: number;
}

export interface PriceList {
  id: number;
  name: string;
  prices: PriceListPrice[];
}

export function readPriceListName(fields: Fields): string {
  return readText(fields, 'name', 'Name');
}

/** Adds a list. The name is trimmed here, and it is unique ignoring case. */
export async function addPriceList(pool: pg.Pool, name: string): Promise<PriceList> {
  const text = name.trim();
  const result = await pool.query(
    'INSERT INTO price_lists (name) VALUES ($1) ON CONFLICT (lower(name)) DO NOTHING RETURNING id, name',
    [text],
  );
  const row = result.rows[0];
  if (!row) throw conflict('name_taken', 'Another price list already has the name.');
  return { id: row.id, name: row.name, prices: [] };
}

/** All lists, oldest first, each with its prices in product order. */
export async function listPriceLists(pool: pg.Pool): Promise<PriceList[]> {
  const lists = (await pool.query('SELECT id, name FROM price_lists ORDER BY id')).rows as {
    id: number;
    name: string;
  }[];
  const prices = (
    await pool.query(
      'SELECT price_list_id, product_id, price_cents FROM price_list_prices ORDER BY price_list_id, product_id',
    )
  ).rows as { price_list_id: number; product_id: number; price_cents: number }[];
  const byList = new Map<number, PriceListPrice[]>();
  for (const row of prices) {
    const list = byList.get(row.price_list_id) ?? [];
    list.push({ productId: row.product_id, priceCents: row.price_cents });
    byList.set(row.price_list_id, list);
  }
  return lists.map((list) => ({ id: list.id, name: list.name, prices: byList.get(list.id) ?? [] }));
}

/** The price and the product of a request. Only a value that is not a whole number is refused here. */
export function readPrice(fields: Fields): { productId: number; priceCents: number } {
  return {
    productId: readWhole(fields, 'productId', 'Product', { max: Number.MAX_SAFE_INTEGER }),
    priceCents: readWhole(fields, 'priceCents', 'Price in cents', { min: 0, max: 10_000_000 }),
  };
}

/** An id outside 1..MAX_ID cannot be a row, so it is refused before the database sees it. */
export function checkId(id: number, what: string): void {
  if (id < 1 || id > MAX_ID) throw notFound(what);
}

export function isForeignKeyViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && Reflect.get(error, 'code') === '23503';
}

/** The id and name of every list, oldest first. */
export async function listPriceListNames(pool: pg.Pool): Promise<{ id: number; name: string }[]> {
  return (await pool.query('SELECT id, name FROM price_lists ORDER BY id')).rows;
}

/** One list with its prices. An unknown id, or one outside 1..MAX_ID, is not_found. */
export async function getPriceList(pool: pg.Pool, id: number): Promise<PriceList> {
  checkId(id, 'Price list');
  return loadPriceList(pool, id);
}

async function loadPriceList(pool: pg.Pool, id: number): Promise<PriceList> {
  const list = (await pool.query('SELECT id, name FROM price_lists WHERE id = $1', [id])).rows[0];
  if (!list) throw notFound('Price list');
  const prices = (
    await pool.query(
      'SELECT product_id, price_cents FROM price_list_prices WHERE price_list_id = $1 ORDER BY product_id',
      [id],
    )
  ).rows as { product_id: number; price_cents: number }[];
  return {
    id: list.id,
    name: list.name,
    prices: prices.map((row) => ({ productId: row.product_id, priceCents: row.price_cents })),
  };
}

/** Answers not_found when the list does not exist. */
export async function requirePriceList(pool: pg.Pool, id: number): Promise<void> {
  checkId(id, 'Price list');
  const row = (await pool.query('SELECT id FROM price_lists WHERE id = $1', [id])).rows[0];
  if (!row) throw notFound('Price list');
}

/** Adds a price or changes it: one row per product per list. */
export const PRICE_UPSERT_SQL = `INSERT INTO price_list_prices (price_list_id, product_id, price_cents) VALUES ($1, $2, $3)
       ON CONFLICT (price_list_id, product_id) DO UPDATE SET price_cents = EXCLUDED.price_cents`;

/** Sets the price of a product on a list, adding it or changing it, and returns the list. */
export async function setPrice(
  pool: pg.Pool,
  listId: number,
  price: { productId: number; priceCents: number },
): Promise<PriceList> {
  checkId(listId, 'Price list');
  checkId(price.productId, 'Product');
  try {
    await pool.query(PRICE_UPSERT_SQL, [listId, price.productId, price.priceCents]);
  } catch (error) {
    if (isForeignKeyViolation(error)) throw notFound('Price list or product');
    throw error;
  }
  return loadPriceList(pool, listId);
}
