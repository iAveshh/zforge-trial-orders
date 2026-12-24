import type pg from 'pg';
import { notFound } from '../http/errors.js';

type Queryable = pg.Pool | pg.PoolClient;

/**
 * Saves an e-mail to the customer of the order, in the caller's transaction, so that it is saved with the order change.
 * The address is read in the same statement, from the customer of the order.
 */
export async function insertEmail(
  db: Queryable,
  orderId: number,
  text: { subject: string; body: string },
): Promise<void> {
  const result = await db.query(
    `INSERT INTO emails (order_id, to_address, subject, body)
     SELECT o.id, c.email, $2, $3 FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.id = $1`,
    [orderId, text.subject, text.body],
  );
  if (result.rowCount === 0) throw notFound('Order');
}
