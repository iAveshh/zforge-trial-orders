import type pg from 'pg';
import { conflict, notFound } from '../http/errors.js';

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

/** Every e-mail, newest first. Ordered by id, which is assigned in the order the e-mails were saved. */
export async function listEmails(pool: pg.Pool) {
  return (
    await pool.query(
      `SELECT id, order_id AS "orderId", to_address AS "to", subject, body, status FROM emails ORDER BY id DESC`,
    )
  ).rows;
}

export interface EmailRow {
  id: number;
  orderId: number;
  to: string;
  subject: string;
  body: string;
  status: string;
}

/** The e-mails of one order, oldest first. */
export async function listEmailsOfOrder(pool: pg.Pool, orderId: number): Promise<EmailRow[]> {
  return (
    await pool.query(
      `SELECT id, order_id AS "orderId", to_address AS "to", subject, body, status FROM emails WHERE order_id = $1 ORDER BY id`,
      [orderId],
    )
  ).rows;
}

/**
 * Sets a sent or failed e-mail back to waiting, so that it is sent again. The subject and body do not change.
 * An e-mail that is waiting already is refused; one that does not exist is not found.
 */
export async function resendEmail(pool: pg.Pool, id: number): Promise<EmailRow> {
  const updated = await pool.query(
    `UPDATE emails SET status = 'waiting' WHERE id = $1 AND status IN ('sent', 'failed')
     RETURNING id, order_id AS "orderId", to_address AS "to", subject, body, status`,
    [id],
  );
  if (updated.rows[0]) return updated.rows[0];
  const existing = await pool.query('SELECT status FROM emails WHERE id = $1', [id]);
  if (existing.rows.length === 0) throw notFound('E-mail');
  throw conflict('wrong_status', 'E-mail is waiting and needs no resend');
}
