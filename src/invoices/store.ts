import type pg from 'pg';
import { findCustomer } from '../customers/store.js';
import { inTransaction } from '../db/pool.js';
import { AppError, conflict, notFound } from '../http/errors.js';
import { getOrder, lockOrder, type Order } from '../orders/store.js';
import type { Status } from '../orders/status.js';
import { charge, type Charge, type PaymentStatus } from '../payments/provider.js';
import { orderTotals, type OrderTotals, type Totals } from '../pricing/totals.js';
import { askInvoiceService, type InvoiceAnswer, type InvoiceRequest } from './service.js';

export interface Invoice extends OrderTotals {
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
  total_cents AS "totalCents", shipping_cents AS "shippingCents", status, issued_at AS "issuedAt"`;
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

async function serviceRequest(
  pool: pg.Pool,
  order: Order,
  shippingCents: number,
  invoice?: Invoice,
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
    shipping_cents: shippingCents,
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
  checkSameTotals(totals, await askInvoiceService(serviceUrl, await serviceRequest(pool, order, totals.shippingCents)));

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
      `INSERT INTO invoices (number, order_id, net_cents, tax_cents, total_cents, shipping_cents, issued_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
      [number, orderId, totals.netCents, totals.taxCents, totals.totalCents, totals.shippingCents, issuedAt],
    );
    return inserted.rows[0];
  });
}

/** The invoice as the service prints it. */
export async function printableInvoice(pool: pg.Pool, serviceUrl: string, id: number): Promise<string> {
  const invoice = await getInvoice(pool, id);
  const order = await getOrder(pool, invoice.orderId);
  const answer = await askInvoiceService(serviceUrl, await serviceRequest(pool, order, invoice.shippingCents, invoice));
  checkSameTotals(invoice, answer);
  return answer.html;
}

/** The line support searches for. Ids only: never the card token, a name or an address. */
function logFailedPayment(invoice: Invoice, customerId: number, status: string, reference: string): void {
  console.log(
    `payment failed invoice=${invoice.number} order=${invoice.orderId} customer=${customerId}` +
      ` amountCents=${invoice.totalCents} status=${status} reference=${reference}`,
  );
}

/** The whole case behind a failed payment, so that support does not have to look it up. */
async function logFailedCase(pool: pg.Pool, invoice: Invoice): Promise<void> {
  const order = await getOrder(pool, invoice.orderId);
  const customer = await findCustomer(pool, order.customerId);
  console.log(`payment case ${JSON.stringify({ invoice, order, customer })}`);
}

/** Pays the whole invoice. Every attempt is recorded, also one that did not succeed. */
export async function payInvoice(
  pool: pg.Pool,
  id: number,
  cardToken: string,
  chargeFn: (cardToken: string, amountCents: number) => Promise<Charge> = charge,
): Promise<{ invoice: Invoice; payment: Payment }> {
  const result = await inTransaction(pool, async (client) => {
    // Locked, so that a second payment waits and then finds the invoice paid.
    const found = await client.query(`SELECT ${COLUMNS} FROM invoices WHERE id = $1 FOR UPDATE`, [id]);
    const invoice: Invoice | undefined = found.rows[0];
    if (!invoice) throw notFound('Invoice');
    if (invoice.status === 'paid') throw conflict('already_paid', 'The invoice is already paid');
    // Read before the provider is asked, on this transaction's client and without locking the order.
    const order = await client.query('SELECT customer_id AS "customerId" FROM orders WHERE id = $1', [invoice.orderId]);
    const customerId: number = order.rows[0].customerId;
    let attempt: Charge;
    try {
      attempt = await chargeFn(cardToken, invoice.totalCents);
    } catch (error) {
      // The error's text stays out of the line: it could hold the card token.
      logFailedPayment(invoice, customerId, 'no_answer', 'none');
      throw error;
    }
    // Written before the attempt is recorded, so that it is there even when recording fails.
    if (attempt.status !== 'succeeded') logFailedPayment(invoice, customerId, attempt.status, attempt.reference);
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
  if (result.payment.status !== 'succeeded') await logFailedCase(pool, result.invoice);
  // Thrown after the commit, so that the attempt stays recorded.
  if (result.payment.status === 'declined') throw conflict('payment_declined', 'The card was declined');
  if (result.payment.status === 'error') {
    throw new AppError(502, 'payment_failed', 'The payment provider failed. Nothing was paid');
  }
  return result;
}
