import pg from 'pg';
import { conflict, invalid, notFound } from '../http/errors.js';
import { readText, type Fields } from '../http/input.js';

const { DatabaseError } = pg;

export interface NewWarehouse {
  name: string;
  city: string;
  phone: string;
  hours: string;
}

export interface Warehouse extends NewWarehouse {
  id: number;
}

export function readWarehouse(fields: Fields): NewWarehouse {
  // readText reads a null as missing; a null hours is not text, so it is refused here.
  if (fields.hours === null) throw invalid('Opening hours must be text');
  return {
    name: readText(fields, 'name', 'Name', { max: 100 }),
    city: readText(fields, 'city', 'City', { max: 100 }),
    phone: readText(fields, 'phone', 'Phone', { max: 40, optional: true }),
    hours: readText(fields, 'hours', 'Opening hours', { max: 60, optional: true }),
  };
}

export async function listWarehouses(pool: pg.Pool): Promise<Warehouse[]> {
  return (await pool.query('SELECT id, name, city, phone, hours FROM warehouses ORDER BY id')).rows;
}

/** The warehouses whose city is the given city, ignoring letter case and spaces around it; the whole name must match. */
export async function listWarehousesInCity(pool: pg.Pool, city: string): Promise<Warehouse[]> {
  return (
    await pool.query(
      'SELECT id, name, city, phone, hours FROM warehouses WHERE lower(btrim(city)) = lower(btrim($1)) ORDER BY id',
      [city],
    )
  ).rows;
}

/** The warehouses whose name holds the given text, ignoring letter case and spaces around it. */
export async function listWarehousesByName(pool: pg.Pool, name: string): Promise<Warehouse[]> {
  return (
    await pool.query(
      'SELECT id, name, city, phone, hours FROM warehouses WHERE strpos(lower(name), lower(btrim($1))) > 0 ORDER BY id',
      [name],
    )
  ).rows;
}

export async function getWarehouse(pool: pg.Pool, id: number): Promise<Warehouse> {
  const row = (await pool.query('SELECT id, name, city, phone, hours FROM warehouses WHERE id = $1', [id])).rows[0];
  if (!row) throw notFound('Warehouse');
  return row;
}

/** Changes the city and phone of one warehouse. The name is never changed here. */
export async function updateWarehouse(
  pool: pg.Pool,
  id: number,
  change: { city: string; phone: string },
): Promise<Warehouse> {
  const row = (
    await pool.query(
      'UPDATE warehouses SET city = $2, phone = $3 WHERE id = $1 RETURNING id, name, city, phone, hours',
      [id, change.city, change.phone],
    )
  ).rows[0];
  if (!row) throw notFound('Warehouse');
  return row;
}

export interface WarehouseProduct {
  id: number;
  code: string;
  name: string;
  quantity: number;
}

/** The products with a stock row in the warehouse, quantity 0 included, in code order. */
export async function listWarehouseProducts(pool: pg.Pool, id: number): Promise<WarehouseProduct[]> {
  return (
    await pool.query(
      `SELECT p.id, p.code, p.name, ps.quantity FROM product_stock ps JOIN products p ON p.id = ps.product_id
       WHERE ps.warehouse_id = $1 ORDER BY p.code`,
      [id],
    )
  ).rows;
}

/** The number of orders that have shipped from the warehouse. Drafts, placed and cancelled orders are not counted. */
export async function countShippedOrders(pool: pg.Pool, id: number): Promise<number> {
  const row = (
    await pool.query("SELECT count(*) AS count FROM orders WHERE warehouse_id = $1 AND status = 'shipped'", [id])
  ).rows[0];
  return Number(row.count);
}

export async function addWarehouse(pool: pg.Pool, warehouse: NewWarehouse): Promise<Warehouse> {
  try {
    const result = await pool.query(
      'INSERT INTO warehouses (name, city, phone, hours) VALUES ($1, $2, $3, $4) RETURNING id, name, city, phone, hours',
      [warehouse.name, warehouse.city, warehouse.phone, warehouse.hours],
    );
    return result.rows[0];
  } catch (error) {
    // The unique index on lower(name) is the guard: a clash in any letter case is refused here.
    if (isNameClash(error)) throw conflict('name_taken', 'A warehouse with this name already exists');
    throw error;
  }
}

function isNameClash(error: unknown): boolean {
  return (
    error instanceof DatabaseError && error.code === '23505' && error.constraint === 'warehouses_name_lower_key'
  );
}
