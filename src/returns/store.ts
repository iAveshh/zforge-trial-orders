import type pg from 'pg';
import { inTransaction } from '../db/pool.js';
import { AppError, conflict, notFound } from '../http/errors.js';
import { refund, type Charge } from '../payments/provider.js';
import { MAX_ID } from '../http/input.js';
import { getOrder, lockOrder } from '../orders/store.js';
import type { ReturnLineInput, ReturnState } from './input.js';
import { returnRefundCents, type RefundLine } from './refund.js';
import { returnViolations } from './rules.js';

export interface ReturnAnswer {
  id: number;
  orderId: number;
  condition: ReturnState;
  lines: ReturnLineInput[];
  refundCents: number;
  /** When the refund was paid, as an ISO time; null until it is refunded. */
  refundedAt: string | null;
}

/**
 * Records a return of a shipped order. The order is locked first, so the rules see the pieces
 * returned by every earlier return; a refused return saves nothing.
 */
export function recordReturn(
  pool: pg.Pool,
  orderId: number,
  condition: ReturnState,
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

    const inserted = await client.query('INSERT INTO returns (order_id, condition) VALUES ($1, $2) RETURNING id', [
      orderId,
      condition,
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
    if (condition === 'unopened') {
      const piecesByProduct = new Map<number, number>();
      for (const line of lines) {
        const productId = byId.get(line.lineId)!.productId;
        piecesByProduct.set(productId, (piecesByProduct.get(productId) ?? 0) + line.quantity);
      }
      for (const productId of [...piecesByProduct.keys()].sort((a, b) => a - b)) {
        // The pieces go back into the warehouse the order shipped from. A shipped order always has one.
        await client.query(
          `INSERT INTO product_stock (product_id, warehouse_id, quantity)
           SELECT $1::integer, o.warehouse_id, $2::integer FROM orders o WHERE o.id = $3
           ON CONFLICT (product_id, warehouse_id) DO UPDATE SET quantity = product_stock.quantity + EXCLUDED.quantity`,
          [productId, piecesByProduct.get(productId), orderId],
        );
      }
    }

    return { id, orderId, condition, lines, refundCents: returnRefundCents(refundLines), refundedAt: null };
  });
}

interface ReturnRow {
  id: number;
  condition: ReturnState;
  refundedAt: Date | null;
  createdAt: Date;
  lineId: number;
  quantity: number;
  unitPriceCents: number;
  taxRate: number;
}

/**
 * Pays back the refund of one return, once. The return row is locked first, then its order, so two
 * calls for one return wait and the second sees `refunded_at` set. The amount is worked out under the
 * lock with the rule of `listReturns`, and stored with the provider's reference.
 */
export function refundReturn(
  pool: pg.Pool,
  returnId: number,
  refundFn: (amountCents: number) => Promise<Charge> = refund,
): Promise<ReturnAnswer> {
  return inTransaction(pool, async (client) => {
    const found = await client.query(
      `SELECT id, order_id AS "orderId", condition, refunded_at AS "refundedAt"
       FROM returns WHERE id = $1 FOR UPDATE`,
      [returnId],
    );
    const ret = found.rows[0];
    if (!ret) throw notFound('Return');
    await lockOrder(client, ret.orderId);
    if (ret.refundedAt) throw conflict('already_refunded', 'The return is already refunded');

    const invoice = (await client.query('SELECT status FROM invoices WHERE order_id = $1', [ret.orderId])).rows[0];
    if (invoice?.status !== 'paid') throw conflict('not_paid', 'The invoice of the order is not paid');

    // The lines of this return and of the earlier returns, as listReturns reads them.
    const rows = (
      await client.query(
        `SELECT r.id, r.condition, r.refunded_at AS "refundedAt", rl.order_line_id AS "lineId", rl.quantity,
           l.unit_price_cents AS "unitPriceCents", l.tax_rate AS "taxRate"
         FROM returns r
         JOIN return_lines rl ON rl.return_id = r.id
         JOIN order_lines l ON l.id = rl.order_line_id
         WHERE r.order_id = $1 AND r.id <= $2
         ORDER BY r.id, rl.id`,
        [ret.orderId, returnId],
      )
    ).rows;
    const returnedBefore = new Map<number, number>();
    const refundLines: RefundLine[] = [];
    for (const row of rows) {
      if (row.id === returnId) {
        refundLines.push({
          orderLineId: row.lineId,
          unitPriceCents: row.unitPriceCents,
          taxRate: row.taxRate,
          before: returnedBefore.get(row.lineId) ?? 0,
          requested: row.quantity,
        });
      } else {
        returnedBefore.set(row.lineId, (returnedBefore.get(row.lineId) ?? 0) + row.quantity);
      }
    }
    const amount = returnRefundCents(refundLines);

    const result = await refundFn(amount);
    // Both throw before the UPDATE below, so nothing is saved.
    if (result.status === 'declined') throw conflict('refund_declined', 'The refund was declined');
    if (result.status === 'error') {
      throw new AppError(502, 'refund_failed', 'The payment provider failed. Nothing was refunded');
    }
    const refundedAt = new Date();
    await client.query(
      'UPDATE returns SET refunded_at = $2, refund_cents = $3, refund_reference = $4 WHERE id = $1',
      [returnId, refundedAt, amount, result.reference],
    );
    const lines = rows
      .filter((row) => row.id === returnId)
      .map((row) => ({ lineId: row.lineId, quantity: row.quantity }));
    return {
      id: returnId,
      orderId: ret.orderId,
      condition: ret.condition,
      lines,
      refundCents: amount,
      refundedAt: refundedAt.toISOString(),
    };
  });
}

/** A return of an order as the page and the list read it, with its time of recording. */
export interface ReturnRecord {
  id: number;
  condition: ReturnState;
  lines: ReturnLineInput[];
  refundCents: number;
  /** When the refund was paid, as an ISO time; null until it is refunded. */
  refundedAt: string | null;
  createdAt: Date;
}

/** The returned lines of an order, one row per line, in return id order. */
async function returnRowsOf(pool: pg.Pool, orderId: number): Promise<ReturnRow[]> {
  const result = await pool.query(
    `SELECT r.id, r.condition, r.refunded_at AS "refundedAt", r.created_at AS "createdAt",
       rl.order_line_id AS "lineId", rl.quantity,
       l.unit_price_cents AS "unitPriceCents", l.tax_rate AS "taxRate"
     FROM returns r
     JOIN return_lines rl ON rl.return_id = r.id
     JOIN order_lines l ON l.id = rl.order_line_id
     WHERE r.order_id = $1
     ORDER BY r.id, rl.id`,
    [orderId],
  );
  return result.rows as ReturnRow[];
}

/**
 * Groups the rows of one order into returns, oldest first, and works out each refund. Each return is
 * priced after the pieces of the earlier returns, as it was when it was recorded.
 */
function priceReturns(rows: ReturnRow[]): ReturnRecord[] {
  // Map keeps insertion order, so the returns stay in id order.
  const groups = new Map<number, ReturnRow[]>();
  for (const row of rows) {
    groups.set(row.id, [...(groups.get(row.id) ?? []), row]);
  }

  const returnedBefore = new Map<number, number>();
  const records: ReturnRecord[] = [];
  for (const [id, group] of groups) {
    const refundLines: RefundLine[] = group.map((row) => ({
      orderLineId: row.lineId,
      unitPriceCents: row.unitPriceCents,
      taxRate: row.taxRate,
      before: returnedBefore.get(row.lineId) ?? 0,
      requested: row.quantity,
    }));
    records.push({
      id,
      condition: group[0]!.condition,
      lines: group.map((row) => ({ lineId: row.lineId, quantity: row.quantity })),
      refundCents: returnRefundCents(refundLines),
      refundedAt: group[0]!.refundedAt?.toISOString() ?? null,
      createdAt: group[0]!.createdAt,
    });
    for (const row of group) {
      returnedBefore.set(row.lineId, (returnedBefore.get(row.lineId) ?? 0) + row.quantity);
    }
  }
  return records;
}

/**
 * The returns of an order, oldest first by id. The refund is not stored, so it is worked out again:
 * each return is priced after the pieces of the earlier returns, as it was when it was recorded.
 * The order is by id, not created_at, because ids are given while the order is locked.
 */
export async function listReturns(pool: pg.Pool, orderId: number): Promise<ReturnAnswer[]> {
  await getOrder(pool, orderId);
  return priceReturns(await returnRowsOf(pool, orderId)).map((record) => ({
    id: record.id,
    orderId,
    condition: record.condition,
    lines: record.lines,
    refundCents: record.refundCents,
    refundedAt: record.refundedAt,
  }));
}

/**
 * The returns of an order with their time of recording, oldest first by id, for the order page. Each
 * refund is worked out as listReturns works it out. An unknown order is not_found.
 */
export async function listReturnRows(pool: pg.Pool, orderId: number): Promise<ReturnRecord[]> {
  await getOrder(pool, orderId);
  return priceReturns(await returnRowsOf(pool, orderId));
}

export interface ReturnDetailLine {
  orderLineId: number;
  quantity: number;
  code: string;
  name: string;
  unitPriceCents: number;
  taxRate: number;
  agreedPrice: boolean;
  normalPriceCents: number | null;
}

export interface ReturnDetail {
  id: number;
  orderId: number;
  condition: ReturnState;
  /** The lines as they were sent; a line named twice appears twice. */
  lines: ReturnDetailLine[];
}

/** One return with its lines, for the credit note. An unknown or malformed id is not_found. */
export async function getReturn(pool: pg.Pool, id: number): Promise<ReturnDetail> {
  if (!Number.isSafeInteger(id) || id < 1 || id > MAX_ID) throw notFound('Return');
  const head = (await pool.query('SELECT id, order_id AS "orderId", condition FROM returns WHERE id = $1', [id]))
    .rows[0];
  if (!head) throw notFound('Return');
  const lines: ReturnDetailLine[] = (
    await pool.query(
      `SELECT rl.order_line_id AS "orderLineId", rl.quantity, l.unit_price_cents AS "unitPriceCents",
         l.tax_rate AS "taxRate", l.agreed_price AS "agreedPrice", l.normal_price_cents AS "normalPriceCents",
         p.code, p.name
       FROM return_lines rl
       JOIN order_lines l ON l.id = rl.order_line_id
       JOIN products p ON p.id = l.product_id
       WHERE rl.return_id = $1 ORDER BY rl.id`,
      [id],
    )
  ).rows;
  return { ...head, lines };
}

/** The pieces of each order line that the returns of an order before `returnId` brought back, by id. */
export async function piecesReturnedBefore(pool: pg.Pool, orderId: number, returnId: number): Promise<Map<number, number>> {
  const result = await pool.query(
    `SELECT rl.order_line_id AS "orderLineId", sum(rl.quantity)::int AS quantity
     FROM return_lines rl JOIN returns r ON r.id = rl.return_id
     WHERE r.order_id = $1 AND r.id < $2 GROUP BY rl.order_line_id`,
    [orderId, returnId],
  );
  return new Map(result.rows.map((row: { orderLineId: number; quantity: number }) => [row.orderLineId, row.quantity]));
}
