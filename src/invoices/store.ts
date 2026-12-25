import type pg from 'pg';
import { findCustomer } from '../customers/store.js';
import { inTransaction } from '../db/pool.js';
import { AppError, conflict, notFound } from '../http/errors.js';
import { getOrder, lockOrder, type Order } from '../orders/store.js';
import type { Status } from '../orders/status.js';
import { charge, type PaymentStatus } from '../payments/provider.js';
import { lineNetCents, orderTotals, type PricedLine, shippingCents, type Totals } from '../pricing/totals.js';
import { askInvoiceService, type InvoiceAnswer, type InvoiceRequest } from './service.js';

export interface Invoice extends Totals {
  id: number;
  number: string;
  orderId: number;
  status: 'open' | 'paid';
  issuedAt: Date;
}

export interface Payment {
  id: number;
  amountCents: number;
  status: PaymentStatus;
  providerReference: string;
  createdAt: Date;
}

const COLUMNS = `id, number, order_id AS "orderId", net_cents AS "netCents", tax_cents AS "taxCents",
  total_cents AS "totalCents", status, issued_at AS "issuedAt"`;
const PAYMENT_COLUMNS = `id, amount_cents AS "amountCents", status, provider_reference AS "providerReference",
  created_at AS "createdAt"`;

export async function getInvoice(pool: pg.Pool, id: number): Promise<Invoice> {
  const invoice = (await pool.query(`SELECT ${COLUMNS} FROM invoices WHERE id = $1`, [id])).rows[0];
  if (!invoice) throw notFound('Invoice');
  return invoice;
}

export async function listPayments(pool: pg.Pool, invoiceId: number): Promise<Payment[]> {
  const sql = `SELECT ${PAYMENT_COLUMNS} FROM payments WHERE invoice_id = $1 ORDER BY id`;
  return (await pool.query(sql, [invoiceId])).rows;
}

/** The address lines of a customer as the invoice service prints them. */
export function customerLines(customer: {
  name: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  postcode: string;
  country: string;
}): string[] {
  return [
    customer.name,
    customer.addressLine1,
    customer.addressLine2,
    `${customer.city} ${customer.postcode}`,
    customer.country,
  ].filter(Boolean);
}

/**
 * The shipping of an invoice, read back from its stored net: the net less the goods. Invoices made before
 * the heavy rate keep their stored shipping, so the printed invoice matches what was saved.
 */
export function invoiceShippingCents(invoice: Totals, lines: PricedLine[]): number {
  return invoice.netCents - lines.reduce((sum, line) => sum + lineNetCents(line), 0);
}

async function serviceRequest(
  pool: pg.Pool,
  order: Order,
  invoice: Invoice | undefined,
  shipping: number,
): Promise<InvoiceRequest> {
  const customer = (await findCustomer(pool, order.customerId))!;
  return {
    number: invoice?.number,
    issued_on: invoice?.issuedAt.toISOString().slice(0, 10),
    customer: customerLines(customer),
    lines: order.lines.map((line) => ({
      description: `${line.code} ${line.name}`,
      quantity: line.quantity,
      unit_price_cents: line.unitPriceCents,
      tax_rate: line.taxRate,
      agreed_price: line.agreedPrice,
      normal_price_cents: line.normalPriceCents,
    })),
    shipping_cents: shipping,
  };
}

/** Refuses the answer of the invoice service when its totals are not ours; nothing is then shown or saved. */
export function checkSameTotals(own: Totals, answer: InvoiceAnswer): void {
  if (
    own.netCents !== answer.netCents ||
    own.taxCents !== answer.taxCents ||
    own.totalCents !== answer.totalCents
  ) {
    throw new AppError(502, 'totals_differ', 'The invoice service computed other totals, so nothing was saved');
  }
}

function checkCanInvoice(status: Status, invoiceId: number | null): void {
  if (status !== 'placed' && status !== 'shipped') {
    throw conflict('wrong_status', `An order that is ${status} cannot be invoiced`);
  }
  if (invoiceId !== null) throw conflict('already_invoiced', 'The order already has an invoice');
}

export async function createInvoice(pool: pg.Pool, serviceUrl: string, orderId: number): Promise<Invoice> {
  const order = await getOrder(pool, orderId);
  checkCanInvoice(order.status, order.invoiceId);
  // The lines of a placed order do not change, so the service is asked before anything is locked.
  const totals = orderTotals(order.lines);
  const shipping = shippingCents(order.lines);
  checkSameTotals(totals, await askInvoiceService(serviceUrl, await serviceRequest(pool, order, undefined, shipping)));

  return inTransaction(pool, async (client) => {
    const status = await lockOrder(client, orderId);
    const existing = await client.query('SELECT id FROM invoices WHERE order_id = $1', [orderId]);
    checkCanInvoice(status, existing.rows[0]?.id ?? null);
    const issuedAt = new Date();
    const year = issuedAt.getUTCFullYear();
    // The counter row stays locked until the commit, so numbers are given out one at a time.
    const counter = await client.query(
      `INSERT INTO invoice_counters (year, last_number) VALUES ($1, 1)
       ON CONFLICT (year) DO UPDATE SET last_number = invoice_counters.last_number + 1
       RETURNING last_number`,
      [year],
    );
    const number = `INV-${year}-${String(counter.rows[0].last_number).padStart(5, '0')}`;
    const inserted = await client.query(
      `INSERT INTO invoices (number, order_id, net_cents, tax_cents, total_cents, issued_at)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${COLUMNS}`,
      [number, orderId, totals.netCents, totals.taxCents, totals.totalCents, issuedAt],
    );
    return inserted.rows[0];
  });
}

/** The invoice as the service prints it. */
export async function printableInvoice(pool: pg.Pool, serviceUrl: string, id: number): Promise<string> {
  const invoice = await getInvoice(pool, id);
  const order = await getOrder(pool, invoice.orderId);
  const shipping = invoiceShippingCents(invoice, order.lines);
  const answer = await askInvoiceService(serviceUrl, await serviceRequest(pool, order, invoice, shipping));
  checkSameTotals(invoice, answer);
  return answer.html;
}

/** Pays the whole invoice. Every attempt is recorded, also one that did not succeed. */
export async function payInvoice(
  pool: pg.Pool,
  id: number,
  cardToken: string,
): Promise<{ invoice: Invoice; payment: Payment }> {
  const result = await inTransaction(pool, async (client) => {
    // Locked, so that a second payment waits and then finds the invoice paid.
    const found = await client.query(`SELECT ${COLUMNS} FROM invoices WHERE id = $1 FOR UPDATE`, [id]);
    const invoice: Invoice | undefined = found.rows[0];
    if (!invoice) throw notFound('Invoice');
    if (invoice.status === 'paid') throw conflict('already_paid', 'The invoice is already paid');
    const attempt = await charge(cardToken, invoice.totalCents);
    const payment = await client.query(
      `INSERT INTO payments (invoice_id, amount_cents, status, provider_reference)
       VALUES ($1, $2, $3, $4) RETURNING ${PAYMENT_COLUMNS}`,
      [id, invoice.totalCents, attempt.status, attempt.reference],
    );
    if (attempt.status === 'succeeded') {
      await client.query(`UPDATE invoices SET status = 'paid' WHERE id = $1`, [id]);
      invoice.status = 'paid';
    }
    return { invoice, payment: payment.rows[0] as Payment };
  });
  // Thrown after the commit, so that the attempt stays recorded.
  if (result.payment.status === 'declined') throw conflict('payment_declined', 'The card was declined');
  if (result.payment.status === 'error') {
    throw new AppError(502, 'payment_failed', 'The payment provider failed. Nothing was paid');
  }
  return result;
}
