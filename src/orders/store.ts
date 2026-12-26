import type pg from 'pg';
import type { Role } from '../accounts/store.js';
import { inTransaction } from '../db/pool.js';
import { insertEmail } from '../emails/store.js';
import { AppError, conflict, notFound } from '../http/errors.js';
import { totalsOf, type WeighedLine } from '../pricing/totals.js';
import { deliveryDate } from './delivery.js';
import { placedEmail, shippedEmail } from './emails.js';
import type { Source } from './input.js';
import { escapeLike } from './search.js';
import { canMove, type Status } from './status.js';

export interface OrderSummary {
  id: number;
  customerId: number;
  customerName: string;
  status: Status;
  deliveryDate: string | null;
  note: string;
  /** The discount code given when the order was made; null when there is none (also for older orders). */
  discountCode: string | null;
  createdAt: Date;
  placedAt: Date | null;
  /** Where the order came from: phone, email or web. */
  source: Source;
  /** The warehouse the order ships from; null until the order is placed. */
  warehouseId: number | null;
  warehouseName: string | null;
}

export interface OrderLine {
  id: number;
  productId: number;
  code: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  taxRate: number;
  /** The product's weight in grams, as it is now. */
  weightGrams: number;
  /** True when the unit price came from the customer's price list when the line was added. */
  agreedPrice: boolean;
  /** The product's normal price when the line was added, for an agreed line; null otherwise. */
  normalPriceCents: number | null;
}

export interface Shipment {
  carrier: string;
  trackingCode: string;
  shippedAt: Date;
}

export interface Order extends OrderSummary {
  /** Hints for the driver; null when the order has none. Not in the list answers. */
  deliveryNote: string | null;
  invoiceId: number | null;
  invoiceNumber: string | null;
  lines: OrderLine[];
  shipment: Shipment | null;
}

type Queryable = pg.Pool | pg.PoolClient;

const SUMMARY = `SELECT o.id, o.customer_id AS "customerId", c.name AS "customerName", o.status,
    o.delivery_date AS "deliveryDate", o.note, o.discount_code AS "discountCode", o.created_at AS "createdAt",
    o.placed_at AS "placedAt", o.source,
    o.warehouse_id AS "warehouseId", w.name AS "warehouseName"
  FROM orders o JOIN customers c ON c.id = o.customer_id LEFT JOIN warehouses w ON w.id = o.warehouse_id`;

/**
 * Every order, newest first; only the orders of one customer when a customer id is given, and only those whose
 * customer name contains the text when the text is not empty (letter case ignored, the text taken literally).
 */
export async function listOrders(pool: pg.Pool, customerId?: number, nameContains?: string): Promise<OrderSummary[]> {
  // PostgreSQL refuses a NUL character in text, and no customer name can contain one: no order matches.
  if (nameContains?.includes('\0')) return [];
  const conditions: string[] = [];
  const values: unknown[] = [];
  if (customerId !== undefined) {
    values.push(customerId);
    conditions.push(`o.customer_id = $${values.length}`);
  }
  if (nameContains) {
    values.push(`%${escapeLike(nameContains)}%`);
    conditions.push(`c.name ILIKE $${values.length} ESCAPE '\\'`);
  }
  const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
  return (await pool.query(`${SUMMARY}${where} ORDER BY o.created_at DESC, o.id DESC`, values)).rows;
}

export interface OrderExportRow extends OrderSummary {
  totalCents: number;
}

/**
 * The shipping saved with the invoice of each order that has one, read in one query. An order without an
 * invoice has no entry.
 */
export async function invoiceShippingByOrder(db: Queryable, orderIds: number[]): Promise<Map<number, number>> {
  const shipping = new Map<number, number>();
  if (orderIds.length === 0) return shipping;
  const result = await db.query(
    `SELECT order_id AS "orderId", shipping_cents AS "shippingCents" FROM invoices WHERE order_id = ANY($1::int[])`,
    [orderIds],
  );
  for (const row of result.rows) shipping.set(row.orderId, row.shippingCents);
  return shipping;
}

/** Every order with its total, newest first. The total is computed from the stored lines and the invoice shipping. */
export async function listOrderExport(pool: pg.Pool, customerId?: number): Promise<OrderExportRow[]> {
  const summaries = await listOrders(pool, customerId);
  const lines = await listLinesOf(pool, summaries.map((order) => order.id));
  const shipping = await invoiceShippingByOrder(pool, summaries.map((order) => order.id));
  return summaries.map((order) => ({
    ...order,
    totalCents: totalsOf(lines.get(order.id) ?? [], shipping.get(order.id) ?? null).totalCents,
  }));
}

export async function listOrdersOfCustomer(pool: pg.Pool, customerId: number): Promise<OrderSummary[]> {
  return (await pool.query(`${SUMMARY} WHERE o.customer_id = $1 ORDER BY o.created_at DESC, o.id DESC`, [customerId]))
    .rows;
}

/** The newest order of every customer that has one, read in one query; on equal times the higher id. Every status. */
export async function newestOrderByCustomer(db: Queryable): Promise<Map<number, { id: number; createdAt: Date }>> {
  const result = await db.query(
    `SELECT DISTINCT ON (customer_id) customer_id AS "customerId", id, created_at AS "createdAt"
     FROM orders ORDER BY customer_id, created_at DESC, id DESC`,
  );
  return new Map(result.rows.map(({ customerId, id, createdAt }) => [customerId, { id, createdAt }]));
}

export async function listLines(db: Queryable, orderId: number): Promise<OrderLine[]> {
  const result = await db.query(
    `SELECT l.id, l.product_id AS "productId", p.code, p.name, l.quantity,
       l.unit_price_cents AS "unitPriceCents", l.tax_rate AS "taxRate", p.weight_grams AS "weightGrams",
       l.agreed_price AS "agreedPrice", l.normal_price_cents AS "normalPriceCents"
     FROM order_lines l JOIN products p ON p.id = l.product_id
     WHERE l.order_id = $1 ORDER BY l.id`,
    [orderId],
  );
  return result.rows;
}

/** The priced lines of many orders in one query. An order with no lines has no entry. */
export async function listLinesOf(db: Queryable, orderIds: number[]): Promise<Map<number, WeighedLine[]>> {
  const lines = new Map<number, WeighedLine[]>();
  if (orderIds.length === 0) return lines;
  const result = await db.query(
    `SELECT l.order_id AS "orderId", l.quantity, l.unit_price_cents AS "unitPriceCents", l.tax_rate AS "taxRate",
       p.weight_grams AS "weightGrams"
     FROM order_lines l JOIN products p ON p.id = l.product_id
     WHERE l.order_id = ANY($1::int[]) ORDER BY l.id`,
    [orderIds],
  );
  for (const { orderId, ...line } of result.rows) {
    lines.set(orderId, [...(lines.get(orderId) ?? []), line]);
  }
  return lines;
}

export async function getOrder(db: Queryable, id: number): Promise<Order> {
  const summary = (await db.query(`${SUMMARY} WHERE o.id = $1`, [id])).rows[0];
  if (!summary) throw notFound('Order');
  const shipment = await db.query(
    `SELECT carrier, tracking_code AS "trackingCode", shipped_at AS "shippedAt" FROM shipments WHERE order_id = $1`,
    [id],
  );
  const invoice = (await db.query('SELECT id, number FROM invoices WHERE order_id = $1', [id])).rows[0];
  const note = (await db.query(`SELECT delivery_note AS "deliveryNote" FROM orders WHERE id = $1`, [id])).rows[0];
  return {
    ...summary,
    deliveryNote: note.deliveryNote,
    invoiceId: invoice?.id ?? null,
    invoiceNumber: invoice?.number ?? null,
    lines: await listLines(db, id),
    shipment: shipment.rows[0] ?? null,
  };
}

export async function createOrder(
  pool: pg.Pool,
  customerId: number,
  note: string,
  deliveryNote: string | null = null,
  discountCode: string | null = null,
  source: Source = 'phone',
): Promise<Order> {
  const result = await pool.query(
    `INSERT INTO orders (customer_id, note, delivery_note, discount_code, source)
     SELECT id, $2, $3, $4, $5 FROM customers WHERE id = $1 RETURNING id`,
    [customerId, note, deliveryNote, discountCode || null, source],
  );
  if (!result.rows[0]) throw notFound('Customer');
  return getOrder(pool, result.rows[0].id);
}

/** Holds the order until the transaction ends, so that changes to one order take turns. */
export async function lockOrder(client: pg.PoolClient, id: number): Promise<Status> {
  const result = await client.query('SELECT status FROM orders WHERE id = $1 FOR UPDATE', [id]);
  if (!result.rows[0]) throw notFound('Order');
  return result.rows[0].status;
}

export function addLine(pool: pg.Pool, orderId: number, productId: number, quantity: number): Promise<Order> {
  return inTransaction(pool, async (client) => {
    if ((await lockOrder(client, orderId)) !== 'draft') {
      throw conflict('not_draft', 'Lines can be added to a draft order only');
    }
    // The price is the product's price on the customer's list when the product is on it, else its normal price.
    // The agreed-price facts come from the same row: whether a list row was found, and the normal price then.
    // One statement: the order row is locked above, and the list rows are read as committed.
    const result = await client.query(
      `INSERT INTO order_lines (order_id, product_id, quantity, unit_price_cents, tax_rate,
         agreed_price, normal_price_cents)
       SELECT $1, p.id, $3, COALESCE(lp.price_cents, p.price_cents), p.tax_rate,
         lp.price_cents IS NOT NULL, CASE WHEN lp.price_cents IS NOT NULL THEN p.price_cents END
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       JOIN products p ON p.id = $2
       LEFT JOIN price_list_prices lp ON lp.price_list_id = c.price_list_id AND lp.product_id = p.id
       WHERE o.id = $1`,
      [orderId, productId, quantity],
    );
    if (result.rowCount === 0) throw notFound('Product');
    return getOrder(client, orderId);
  });
}

async function checkMove(client: pg.PoolClient, id: number, to: Status): Promise<void> {
  const from = await lockOrder(client, id);
  if (!canMove(from, to)) throw conflict('wrong_status', `An order that is ${from} cannot become ${to}`);
}

/**
 * The warehouse an order ships from: the first by name, letter case ignored, that holds every product of
 * the order in the quantity the order needs (the lines of one product added up). When none holds it, the
 * first by name. Nothing is reserved here; shipOrder takes the stock.
 */
async function chooseWarehouse(client: pg.PoolClient, orderId: number): Promise<number> {
  const result = await client.query(
    `WITH needed AS (
       SELECT product_id, sum(quantity)::integer AS quantity FROM order_lines WHERE order_id = $1 GROUP BY product_id
     )
     SELECT w.id, bool_and(coalesce(ps.quantity, 0) >= n.quantity) AS holds
     FROM warehouses w
     CROSS JOIN needed n
     LEFT JOIN product_stock ps ON ps.warehouse_id = w.id AND ps.product_id = n.product_id
     GROUP BY w.id, w.name
     ORDER BY holds DESC, lower(w.name), w.id
     LIMIT 1`,
    [orderId],
  );
  if (!result.rows[0]) throw conflict('no_warehouse', 'There is no warehouse to ship from');
  return result.rows[0].id;
}

export function placeOrder(pool: pg.Pool, id: number): Promise<Order> {
  return inTransaction(pool, async (client) => {
    await checkMove(client, id, 'placed');
    if ((await listLines(client, id)).length === 0) throw conflict('no_lines', 'The order has no lines');
    const warehouseId = await chooseWarehouse(client, id);
    const now = new Date();
    await client.query(
      `UPDATE orders SET status = 'placed', placed_at = $2, delivery_date = $3, warehouse_id = $4 WHERE id = $1`,
      [id, now, deliveryDate(now), warehouseId],
    );
    const order = await getOrder(client, id);
    await insertEmail(client, id, placedEmail(order));
    return order;
  });
}

/** Only an admin cancels a placed order; staff cancel drafts. A customer's cancel is refused before this call. */
export function cancelOrder(pool: pg.Pool, id: number, viewer: Role | undefined): Promise<Order> {
  return inTransaction(pool, async (client) => {
    const from = await lockOrder(client, id);
    if (viewer === 'staff' && from === 'placed') {
      throw new AppError(403, 'not_allowed', 'Only an admin can cancel a placed order');
    }
    if (!canMove(from, 'cancelled')) throw conflict('wrong_status', `An order that is ${from} cannot become cancelled`);
    // Invoice numbers have no gaps, so an invoice is never taken back.
    if ((await client.query('SELECT 1 FROM invoices WHERE order_id = $1', [id])).rowCount) {
      throw conflict('invoiced', 'An order with an invoice cannot be cancelled');
    }
    await client.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [id]);
    return getOrder(client, id);
  });
}

export function shipOrder(pool: pg.Pool, id: number, carrier: string, trackingCode: string): Promise<Order> {
  return inTransaction(pool, async (client) => {
    await checkMove(client, id, 'shipped');
    // The order row is locked by checkMove, so its warehouse is the one chosen when it was placed.
    const warehouseId = (await client.query('SELECT warehouse_id FROM orders WHERE id = $1', [id])).rows[0].warehouse_id;
    // Always in product order, so that two shipments cannot wait for each other.
    const needed = await client.query(
      `SELECT product_id AS "productId", sum(quantity) AS quantity FROM order_lines
       WHERE order_id = $1 GROUP BY product_id ORDER BY product_id`,
      [id],
    );
    for (const { productId, quantity } of needed.rows) {
      // The condition is checked again after waiting for another shipment of the same product.
      const taken = await client.query(
        `UPDATE product_stock SET quantity = quantity - $2
         WHERE product_id = $1 AND warehouse_id = $3 AND quantity >= $2`,
        [productId, quantity, warehouseId],
      );
      if (taken.rowCount === 0) {
        const product = await client.query(
          `SELECT p.code, w.name AS "warehouseName", coalesce(ps.quantity, 0) AS stock
           FROM products p JOIN warehouses w ON w.id = $2
           LEFT JOIN product_stock ps ON ps.product_id = p.id AND ps.warehouse_id = w.id
           WHERE p.id = $1`,
          [productId, warehouseId],
        );
        const { code, warehouseName, stock } = product.rows[0];
        throw conflict(
          'not_enough_stock',
          `Not enough stock of ${code} in ${warehouseName}: ${stock} left, ${quantity} needed`,
        );
      }
    }
    await client.query('INSERT INTO shipments (order_id, carrier, tracking_code) VALUES ($1, $2, $3)', [
      id,
      carrier,
      trackingCode,
    ]);
    await client.query(`UPDATE orders SET status = 'shipped' WHERE id = $1`, [id]);
    const order = await getOrder(client, id);
    await insertEmail(client, id, shippedEmail(order, order.shipment!));
    return order;
  });
}
