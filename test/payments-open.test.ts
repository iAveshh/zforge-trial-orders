import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newProduct, placedOrder } from './helpers/orders.js';
import { payInvoice } from '../src/invoices/store.js';

let service: Running;
let app: TestApp;
let productId: number;
let log: MockInstance<typeof console.log>;

beforeAll(async () => {
  service = await startInvoiceService();
  app = await startApp({ invoiceServiceUrl: service.url });
  productId = (await newProduct(app, { priceCents: 1250, taxRate: 2000, stock: 100 })).id;
});
afterAll(async () => {
  await app.stop();
  await service.stop();
});
beforeEach(() => {
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function newInvoice() {
  const order = await placedOrder(app, productId, 2);
  const invoice = (await app.post(`/api/orders/${order.id}/invoice`)).json;
  return { id: invoice.id as number, number: invoice.number as string, order };
}
type Made = Awaited<ReturnType<typeof newInvoice>>;

/** An invoice of 3750 with a succeeded payment of 1000. */
async function partlyPaid() {
  const invoice = await newInvoice();
  await app.db.pool.query(
    `INSERT INTO payments (invoice_id, amount_cents, status, provider_reference) VALUES ($1, 1000, 'succeeded', $2)`,
    [invoice.id, `pay_seed_${invoice.id}`],
  );
  return invoice;
}

const pay = (invoiceId: number, cardToken: string) => app.post(`/api/invoices/${invoiceId}/pay`, { cardToken });
const rows = async (invoiceId: number) =>
  (
    await app.db.pool.query(
      'SELECT status, amount_cents, provider_reference FROM payments WHERE invoice_id = $1 ORDER BY id',
      [invoiceId],
    )
  ).rows;
const succeededSum = async (invoiceId: number) =>
  (await rows(invoiceId))
    .filter((row) => row.status === 'succeeded')
    .reduce((sum, row) => sum + Number(row.amount_cents), 0);
const line = (invoice: Made, amountCents: number, status: string, reference: string) =>
  `payment failed invoice=${invoice.number} order=${invoice.order.id} customer=${invoice.order.customerId}` +
  ` amountCents=${amountCents} status=${status} reference=${reference}`;

describe('paying one invoice that is partly paid', () => {
  it('charges what is open, keeps the shape of the answer and then refuses', async () => {
    const invoice = await partlyPaid();
    const response = await pay(invoice.id, 'tok_ok');

    expect(response.status).toBe(200);
    expect(response.json.payment.amountCents).toBe(2750);
    expect(response.json.invoice.status).toBe('paid');
    expect(Object.keys(response.json.invoice)).not.toContain('paidCents');
    expect(Object.keys(response.json.invoice)).not.toContain('openCents');
    expect(await succeededSum(invoice.id)).toBe(3750);
    expect(log.mock.calls).toEqual([]);

    const again = await pay(invoice.id, 'tok_ok');
    expect([again.status, again.json.error.code]).toEqual([409, 'already_paid']);
  });

  it('refuses a paid invoice that has no payment rows', async () => {
    const invoice = await newInvoice();
    await app.db.pool.query(`UPDATE invoices SET status = 'paid' WHERE id = $1`, [invoice.id]);
    const response = await pay(invoice.id, 'tok_ok');
    expect([response.status, response.json.error.code]).toEqual([409, 'already_paid']);
  });

  it('does not count declined and failed attempts', async () => {
    const invoice = await newInvoice();
    expect((await pay(invoice.id, 'tok_declined')).status).toBe(409);
    expect((await pay(invoice.id, 'tok_error')).status).toBe(502);
    expect((await pay(invoice.id, 'tok_ok')).json.payment.amountCents).toBe(3750);
  });

  it('writes the open amount in the payment failed line', async () => {
    const invoice = await partlyPaid();
    const response = await pay(invoice.id, 'tok_declined');
    expect([response.status, response.json.error.code]).toEqual([409, 'payment_declined']);
    const reference = (await rows(invoice.id))[1].provider_reference;
    expect(log.mock.calls).toEqual([[line(invoice, 2750, 'declined', reference)]]);
  });

  it('asks a provider that throws for the open amount and records nothing', async () => {
    const invoice = await partlyPaid();
    const thrown = new Error('no answer');
    const provider = vi.fn(async (): Promise<never> => {
      throw thrown;
    });

    await expect(payInvoice(app.db.pool, invoice.id, 'tok_secret', provider)).rejects.toBe(thrown);

    expect(provider).toHaveBeenCalledExactlyOnceWith('tok_secret', 2750);
    expect(log.mock.calls).toEqual([[line(invoice, 2750, 'no_answer', 'none')]]);
    expect(await rows(invoice.id)).toHaveLength(1);
  });
});
