import type pg from 'pg';
import { conflict } from '../http/errors.js';
import { readText, type Fields } from '../http/input.js';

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
