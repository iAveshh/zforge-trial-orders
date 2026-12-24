import type pg from 'pg';
import { isLowStock } from '../products/store.js';
import { listWarehouses, type Warehouse } from '../warehouses/store.js';

/** One product's row of the stock report: its quantity in each warehouse, in warehouse order. */
export interface ReportRow {
  id: number;
  code: string;
  name: string;
  reorderLevel: number;
  quantities: number[];
  total: number;
  low: boolean;
}

/** One stock row of the query: a product with the quantity in one warehouse (null when it has none). */
interface FlatStock {
  productId: number;
  code: string;
  name: string;
  reorderLevel: number;
  warehouseId: number | null;
  quantity: number;
}

/**
 * Groups the flat stock rows by product, keeping the order of the input (the SQL orders by code).
 * Low products come first; the sort is stable, so each group keeps the code order.
 */
export function buildStockRows(warehouses: Warehouse[], flat: FlatStock[]): ReportRow[] {
  const byProduct = new Map<number, ReportRow>();
  const position = new Map(warehouses.map((warehouse, index) => [warehouse.id, index]));
  for (const stock of flat) {
    let row = byProduct.get(stock.productId);
    if (!row) {
      row = {
        id: stock.productId,
        code: stock.code,
        name: stock.name,
        reorderLevel: stock.reorderLevel,
        quantities: warehouses.map(() => 0),
        total: 0,
        low: false,
      };
      byProduct.set(stock.productId, row);
    }
    if (stock.warehouseId !== null) {
      const index = position.get(stock.warehouseId);
      if (index !== undefined) row.quantities[index] = stock.quantity;
    }
  }
  const rows = [...byProduct.values()];
  for (const row of rows) {
    row.total = row.quantities.reduce((sum, quantity) => sum + quantity, 0);
    row.low = isLowStock({ stock: row.total, reorderLevel: row.reorderLevel });
  }
  return [...rows.filter((row) => row.low), ...rows.filter((row) => !row.low)];
}

/** The stock report: the warehouses in id order, and one row per product. */
export async function stockReport(pool: pg.Pool): Promise<{ warehouses: Warehouse[]; rows: ReportRow[] }> {
  const warehouses = await listWarehouses(pool);
  const flat = (
    await pool.query(
      `SELECT p.id AS "productId", p.code, p.name, p.reorder_level AS "reorderLevel",
              ps.warehouse_id AS "warehouseId", coalesce(ps.quantity, 0) AS quantity
       FROM products p LEFT JOIN product_stock ps ON ps.product_id = p.id
       ORDER BY p.code`,
    )
  ).rows;
  return { warehouses, rows: buildStockRows(warehouses, flat) };
}
