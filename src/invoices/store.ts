import type pg from 'pg';
import { findCustomer } from '../customers/store.js';
import { inTransaction } from '../db/pool.js';
import { AppError, conflict, notFound } from '../http/errors.js';
import { getOrder, lockOrder, type Order } from '../orders/store.js';
import type { Status } from '../orders/status.js';
import { charge, type Charge, type PaymentStatus } from '../payments/provider.js';
import { splitAmount } from '../payments/split.js';
import { orderTotals, type OrderTotals, type Totals } from '../pricing/totals.js';
import { openCents, paidByInvoice } from './open.js';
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
function logFailedPayment(
  invoice: Pick<Invoice, 'number' | 'orderId'>,
  customerId: number,
  amountCents: number,
  status: string,
  reference: string,
): void {
  console.log(
    `payment failed invoice=${invoice.number} order=${invoice.orderId} customer=${customerId}` +
      ` amountCents=${amountCents} status=${status} reference=${reference}`,
  );
}

/** Refuses the caller of a charge that did not succeed. */
function checkCharged(status: PaymentStatus): void {
  if (status === 'declined') throw conflict('payment_declined', 'The card was declined');
  if (status === 'error') throw new AppError(502, 'payment_failed', 'The payment provider failed. Nothing was paid');
}

/** Pays what is open on the invoice. Every attempt is recorded, also one that did not succeed. */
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
    const open = openCents(invoice, (await paidByInvoice(client, [id])).get(id) ?? 0);
    if (open === 0) throw conflict('already_paid', 'The invoice is already paid');
    // Read before the provider is asked, on this transaction's client and without locking the order.
    const order = await client.query('SELECT customer_id AS "customerId" FROM orders WHERE id = $1', [invoice.orderId]);
    const customerId: number = order.rows[0].customerId;
    let attempt: Charge;
    try {
      attempt = await chargeFn(cardToken, open);
    } catch (error) {
      // The error's text stays out of the line: it could hold the card token.
      logFailedPayment(invoice, customerId, open, 'no_answer', 'none');
      throw error;
    }
    // Written before the attempt is recorded, so that it is there even when recording fails.
    if (attempt.status !== 'succeeded') logFailedPayment(invoice, customerId, open, attempt.status, attempt.reference);
    const payment = await client.query(
      `INSERT INTO payments (invoice_id, amount_cents, status, provider_reference)
       VALUES ($1, $2, $3, $4) RETURNING ${PAYMENT_COLUMNS}`,
      [id, open, attempt.status, attempt.reference],
    );
    if (attempt.status === 'succeeded') {
      await client.query(`UPDATE invoices SET status = 'paid' WHERE id = $1`, [id]);
      invoice.status = 'paid';
    }
    return { invoice, payment: payment.rows[0] as Payment };
  });
  // Thrown after the commit, so that the attempt stays recorded.
  checkCharged(result.payment.status);
  return result;
}

/** One charge over several invoices of one customer, split by what is open. Every attempt is recorded. */
export async function payInvoices(
  pool: pg.Pool,
  cardToken: string,
  amountCents: number,
  invoiceIds: number[],
  chargeFn: (cardToken: string, amountCents: number) => Promise<Charge> = charge,
) {
  const ids = [...invoiceIds].sort((a, b) => a - b);
  const result = await inTransaction(pool, async (client) => {
    // Locked in ascending id, so that two payments take turns and cannot deadlock.
    const found = await client.query(
      `SELECT ${COLUMNS} FROM invoices WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE`,
      [ids],
    );
    const invoices: Invoice[] = found.rows;
    if (invoices.length < ids.length) throw notFound('Invoice');
    // Read before the provider is asked, without locking the orders.
    const owners = await client.query(
      `SELECT DISTINCT o.customer_id AS "customerId" FROM invoices i JOIN orders o ON o.id = i.order_id
       WHERE i.id = ANY($1::int[])`,
      [ids],
    );
    if (owners.rows.length > 1) throw conflict('mixed_customers', 'The invoices belong to more than one customer');
    const customerId: number = owners.rows[0].customerId;
    const paid = await paidByInvoice(client, ids);
    const open = invoices.map((invoice) => openCents(invoice, paid.get(invoice.id) ?? 0));
    if (amountCents > open.reduce((sum, value) => sum + value, 0)) {
      throw conflict('too_much', 'The amount is more than is open on these invoices');
    }
    if (open.includes(0)) throw conflict('already_paid', 'One of the invoices is already paid');
    const shares = splitAmount(amountCents, open);
    const logFailed = (status: string, reference: string) => {
      for (const [index, invoice] of invoices.entries()) {
        const share = shares[index]!;
        if (share > 0) logFailedPayment(invoice, customerId, share, status, reference);
      }
    };
    let attempt: Charge;
    try {
      attempt = await chargeFn(cardToken, amountCents);
    } catch (error) {
      // The error's text stays out of the line: it could hold the card token.
      logFailed('no_answer', 'none');
      throw error;
    }
    // Written before the attempts are recorded, so that they are there even when recording fails.
    if (attempt.status !== 'succeeded') logFailed(attempt.status, attempt.reference);
    const succeeded = attempt.status === 'succeeded';
    const answer = {
      payments: [] as { invoiceId: number; amountCents: number }[],
      invoices: [] as { id: number; paidCents: number; status: Invoice['status'] }[],
    };
    for (const [index, invoice] of invoices.entries()) {
      const share = shares[index]!;
      if (share > 0) {
        await client.query(
          `INSERT INTO payments (invoice_id, amount_cents, status, provider_reference) VALUES ($1, $2, $3, $4)`,
          [invoice.id, share, attempt.status, attempt.reference],
        );
      }
      const settled = succeeded && share === open[index];
      if (settled) await client.query(`UPDATE invoices SET status = 'paid' WHERE id = $1`, [invoice.id]);
      answer.payments.push({ invoiceId: invoice.id, amountCents: share });
      answer.invoices.push({
        id: invoice.id,
        paidCents: (paid.get(invoice.id) ?? 0) + (succeeded ? share : 0),
        status: settled ? 'paid' : invoice.status,
      });
    }
    return { status: attempt.status, answer };
  });
  // Thrown after the commit, so that the attempt stays recorded.
  checkCharged(result.status);
  return result.answer;
}
