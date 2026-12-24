import type pg from 'pg';
import { isLowStock } from '../products/store.js';
import { listWarehouses, type Warehouse } from '../warehouses/store.js';
import type { ReturnState } from '../returns/input.js';
import { lineRefundCents } from '../returns/refund.js';

/** One returned line of the returns report: the line of the return, with its product and the line's price. */
export interface ReturnsEntry {
  returnId: number;
  condition: ReturnState;
  orderLineId: number;
  productId: number;
  code: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  taxRate: number;
}

/** One product's row of the returns report. */
export interface ReturnsRow {
  productId: number;
  code: string;
  name: string;
  unopened: number;
  damaged: number;
  refundCents: number;
}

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

/**
 * Groups the returned lines into one row per product. Returns are priced oldest first, each line's
 * refund after the pieces of that line returned by earlier returns, as the refunds are priced. A line
 * named twice in one return is priced once. The input order does not matter.
 */
export function buildReturnsRows(entries: ReturnsEntry[]): ReturnsRow[] {
  const returnIds = [...new Set(entries.map((entry) => entry.returnId))].sort((a, b) => a - b);
  const byReturn = new Map<number, ReturnsEntry[]>();
  for (const entry of entries) {
    byReturn.set(entry.returnId, [...(byReturn.get(entry.returnId) ?? []), entry]);
  }

  const byProduct = new Map<number, ReturnsRow>();
  const returnedBefore = new Map<number, number>();
  for (const returnId of returnIds) {
    // The pieces of each line this return brings back, summed over its entries for that line.
    const groups = new Map<number, { entry: ReturnsEntry; quantity: number }>();
    for (const entry of byReturn.get(returnId)!) {
      const group = groups.get(entry.orderLineId);
      if (!group) {
        groups.set(entry.orderLineId, { entry, quantity: entry.quantity });
        continue;
      }
      if (group.entry.unitPriceCents !== entry.unitPriceCents || group.entry.taxRate !== entry.taxRate) {
        throw new Error(`Order line ${entry.orderLineId} has entries that disagree on price or tax rate.`);
      }
      group.quantity += entry.quantity;
    }

    for (const { entry, quantity } of groups.values()) {
      const before = returnedBefore.get(entry.orderLineId) ?? 0;
      const refund = lineRefundCents(
        { unitPriceCents: entry.unitPriceCents, taxRate: entry.taxRate },
        before,
        quantity,
      );
      let row = byProduct.get(entry.productId);
      if (!row) {
        row = { productId: entry.productId, code: entry.code, name: entry.name, unopened: 0, damaged: 0, refundCents: 0 };
        byProduct.set(entry.productId, row);
      }
      row.refundCents += refund;
      if (entry.condition === 'unopened') row.unopened += quantity;
      else row.damaged += quantity;
    }

    // Updated only after the whole return, so `before` does not advance inside one return.
    for (const { entry, quantity } of groups.values()) {
      returnedBefore.set(entry.orderLineId, (returnedBefore.get(entry.orderLineId) ?? 0) + quantity);
    }
  }

  const rows = [...byProduct.values()];
  return rows.sort((a, b) => {
    const pieces = b.unopened + b.damaged - (a.unopened + a.damaged);
    if (pieces !== 0) return pieces;
    return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
  });
}

/** The returns report: one row per product with returned pieces. Reads only; refunds count whether paid or not. */
export async function returnsReport(pool: pg.Pool): Promise<ReturnsRow[]> {
  const rows: ReturnsEntry[] = (
    await pool.query(
      `SELECT r.id AS "returnId", r.condition, rl.order_line_id AS "orderLineId", rl.quantity,
              l.product_id AS "productId", p.code, p.name,
              l.unit_price_cents AS "unitPriceCents", l.tax_rate AS "taxRate"
       FROM return_lines rl
       JOIN returns r ON r.id = rl.return_id
       JOIN order_lines l ON l.id = rl.order_line_id
       JOIN products p ON p.id = l.product_id
       ORDER BY r.id, rl.id`,
    )
  ).rows;
  return buildReturnsRows(rows);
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
