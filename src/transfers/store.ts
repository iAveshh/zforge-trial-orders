import type pg from 'pg';
import { inTransaction } from '../db/pool.js';
import { AppError, invalid, notFound } from '../http/errors.js';
import { PLACED_LINES } from '../orders/reserved.js';
import { MAX_QUANTITY, type Transfer } from './input.js';

/** The count of one warehouse after a transfer. */
export interface MovedCount {
  warehouseId: number;
  quantity: number;
}

export interface TransferResult extends Transfer {
  from: MovedCount;
  to: MovedCount;
}

function isForeignKeyViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && Reflect.get(error, 'code') === '23503';
}

/**
 * Moves stock of one product from one warehouse to another in one transaction. Only free pieces (not held
 * by a placed order) move. Both rows are inserted
 * and locked in ascending warehouse id order, so two opposite transfers cannot deadlock. Nothing changes
 * on any failure.
 */
export async function transferStock(pool: pg.Pool, transfer: Transfer): Promise<TransferResult> {
  const { productId, fromWarehouseId, toWarehouseId, quantity } = transfer;
  const [low, high] = [fromWarehouseId, toWarehouseId].sort((a, b) => a - b) as [number, number];
  try {
    return await inTransaction(pool, async (client) => {
      // The same product lock as placing takes, before the stock rows.
      await client.query('SELECT id FROM products WHERE id = $1 FOR NO KEY UPDATE', [productId]);
      // Both rows exist, so the lock below has something to wait for; a row that exists already is left alone.
      await client.query(
        `INSERT INTO product_stock (product_id, warehouse_id, quantity) VALUES ($1, $2, 0), ($1, $3, 0)
         ON CONFLICT (product_id, warehouse_id) DO NOTHING`,
        [productId, low, high],
      );
      const locked = await client.query(
        `SELECT warehouse_id AS "warehouseId", quantity FROM product_stock
         WHERE product_id = $1 AND warehouse_id IN ($2, $3) ORDER BY warehouse_id FOR UPDATE`,
        [productId, low, high],
      );
      const countOf = (warehouseId: number): number =>
        locked.rows.find((row) => row.warehouseId === warehouseId)?.quantity ?? 0;

      const source = countOf(fromWarehouseId);
      // A later statement than the lock, so it sees every placing that held the rows before.
      const reserved: number = (
        await client.query(
          `SELECT coalesce(sum(l.quantity), 0) AS reserved FROM ${PLACED_LINES}
           WHERE l.product_id = $1 AND o.warehouse_id = $2`,
          [productId, fromWarehouseId],
        )
      ).rows[0].reserved;
      const free = source - reserved;
      if (free < quantity) {
        const product = (await client.query('SELECT code FROM products WHERE id = $1', [productId])).rows[0];
        const warehouse = (await client.query('SELECT name FROM warehouses WHERE id = $1', [fromWarehouseId])).rows[0];
        throw new AppError(
          409,
          'not_enough_stock',
          `Not enough stock of ${product.code} in ${warehouse.name}: ${Math.max(0, free)} left, ${quantity} needed`,
        );
      }
      if (countOf(toWarehouseId) + quantity > MAX_QUANTITY) {
        throw invalid(`Destination warehouse would hold more than ${MAX_QUANTITY} pieces`);
      }

      await client.query('UPDATE product_stock SET quantity = quantity - $3 WHERE product_id = $1 AND warehouse_id = $2', [
        productId,
        fromWarehouseId,
        quantity,
      ]);
      await client.query('UPDATE product_stock SET quantity = quantity + $3 WHERE product_id = $1 AND warehouse_id = $2', [
        productId,
        toWarehouseId,
        quantity,
      ]);

      // Read after the move, in the same transaction.
      const after = (
        await client.query(
          `SELECT warehouse_id AS "warehouseId", quantity FROM product_stock
           WHERE product_id = $1 AND warehouse_id IN ($2, $3)`,
          [productId, fromWarehouseId, toWarehouseId],
        )
      ).rows as MovedCount[];
      const afterOf = (warehouseId: number): MovedCount => ({
        warehouseId,
        quantity: after.find((row) => row.warehouseId === warehouseId)?.quantity ?? 0,
      });

      return {
        productId,
        fromWarehouseId,
        toWarehouseId,
        quantity,
        from: afterOf(fromWarehouseId),
        to: afterOf(toWarehouseId),
      };
    });
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      // Each foreign key is named: the product one and the warehouse one.
      if (Reflect.get(error as object, 'constraint') === 'product_stock_warehouse_id_fkey') {
        throw new AppError(404, 'not_found', 'fromWarehouseId or toWarehouseId names no warehouse');
      }
      throw notFound('Product');
    }
    throw error;
  }
}
