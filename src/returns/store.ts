import type pg from 'pg';
import { inTransaction } from '../db/pool.js';
import { conflict } from '../http/errors.js';
import { lockOrder } from '../orders/store.js';
import type { ReturnLineInput, ReturnState } from './input.js';
import { returnRefundCents, type RefundLine } from './refund.js';
import { returnViolations } from './rules.js';

export interface ReturnAnswer {
  id: number;
  orderId: number;
  state: ReturnState;
  lines: ReturnLineInput[];
  refundCents: number;
}

/**
 * Records a return of a shipped order. The order is locked first, so the rules see the pieces
 * returned by every earlier return; a refused return saves nothing.
 */
export function recordReturn(
  pool: pg.Pool,
  orderId: number,
  state: ReturnState,
  lines: ReturnLineInput[],
): Promise<ReturnAnswer> {
  return inTransaction(pool, async (client) => {
    const status = await lockOrder(client, orderId);
    const shipment = (
      await client.query('SELECT shipped_at AS "shippedAt" FROM shipments WHERE order_id = $1', [orderId])
    ).rows[0];

    const requestedIds = [...new Set(lines.map((line) => line.lineId))];
    const lineRows: {
      id: number;
      orderId: number;
      productId: number;
      quantity: number;
      unitPriceCents: number;
      taxRate: number;
    }[] = (
      await client.query(
        `SELECT id, order_id AS "orderId", product_id AS "productId", quantity,
           unit_price_cents AS "unitPriceCents", tax_rate AS "taxRate"
         FROM order_lines WHERE id = ANY($1::int[])`,
        [requestedIds],
      )
    ).rows;
    const returned = new Map<number, number>(
      (
        await client.query(
          `SELECT rl.order_line_id AS "orderLineId", sum(rl.quantity)::int AS "returnedQuantity"
           FROM return_lines rl JOIN returns r ON r.id = rl.return_id
           WHERE r.order_id = $1 GROUP BY rl.order_line_id`,
          [orderId],
        )
      ).rows.map((row: { orderLineId: number; returnedQuantity: number }): [number, number] => [
        row.orderLineId,
        row.returnedQuantity,
      ]),
    );
    const orderLines = lineRows.map((line) => ({ ...line, returnedQuantity: returned.get(line.id) ?? 0 }));

    const violations = returnViolations({
      order: { id: orderId, status },
      shippedAt: shipment?.shippedAt ?? null,
      requestedAt: new Date(),
      lines: lines.map((line) => ({ orderLineId: line.lineId, quantity: line.quantity })),
      orderLines,
    });
    if (violations.length > 0) {
      throw conflict('return_not_allowed', violations.map((violation) => violation.message).join(' '));
    }

    const byId = new Map(orderLines.map((line) => [line.id, line]));
    const refundLines: RefundLine[] = lines.map((line) => {
      const orderLine = byId.get(line.lineId)!;
      return {
        orderLineId: line.lineId,
        unitPriceCents: orderLine.unitPriceCents,
        taxRate: orderLine.taxRate,
        before: returned.get(line.lineId) ?? 0,
        requested: line.quantity,
      };
    });

    const inserted = await client.query('INSERT INTO returns (order_id, state) VALUES ($1, $2) RETURNING id', [
      orderId,
      state,
    ]);
    const id: number = inserted.rows[0].id;
    for (const line of lines) {
      await client.query('INSERT INTO return_lines (return_id, order_line_id, quantity) VALUES ($1, $2, $3)', [
        id,
        line.lineId,
        line.quantity,
      ]);
    }

    // Only unopened goods go back into stock. Products are updated in product order, as shipOrder does.
    if (state === 'unopened') {
      const piecesByProduct = new Map<number, number>();
      for (const line of lines) {
        const productId = byId.get(line.lineId)!.productId;
        piecesByProduct.set(productId, (piecesByProduct.get(productId) ?? 0) + line.quantity);
      }
      for (const productId of [...piecesByProduct.keys()].sort((a, b) => a - b)) {
        await client.query('UPDATE products SET stock = stock + $2 WHERE id = $1', [
          productId,
          piecesByProduct.get(productId),
        ]);
      }
    }

    return { id, orderId, state, lines, refundCents: returnRefundCents(refundLines) };
  });
}
