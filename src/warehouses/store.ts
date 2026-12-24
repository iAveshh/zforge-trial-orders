import type pg from 'pg';
import { readText, type Fields } from '../http/input.js';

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
  const result = await pool.query(
    'INSERT INTO warehouses (name, city) VALUES ($1, $2) RETURNING id, name, city',
    [warehouse.name, warehouse.city],
  );
  return result.rows[0];
}
