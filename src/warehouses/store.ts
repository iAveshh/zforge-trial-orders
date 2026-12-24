import pg from 'pg';
import { conflict } from '../http/errors.js';
import { readText, type Fields } from '../http/input.js';

const { DatabaseError } = pg;

export interface NewWarehouse {
  name: string;
  city: string;
}

export interface Warehouse extends NewWarehouse {
  id: number;
}

export function readWarehouse(fields: Fields): NewWarehouse {
  return {
    name: readText(fields, 'name', 'Name', { max: 100 }),
    city: readText(fields, 'city', 'City', { max: 100 }),
  };
}

export async function listWarehouses(pool: pg.Pool): Promise<Warehouse[]> {
  return (await pool.query('SELECT id, name, city FROM warehouses ORDER BY id')).rows;
}

export async function addWarehouse(pool: pg.Pool, warehouse: NewWarehouse): Promise<Warehouse> {
  try {
    const result = await pool.query(
      'INSERT INTO warehouses (name, city) VALUES ($1, $2) RETURNING id, name, city',
      [warehouse.name, warehouse.city],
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
