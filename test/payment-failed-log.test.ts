import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newProduct, placedOrder } from './helpers/orders.js';
import { payInvoice } from '../src/invoices/store.js';
import { charge } from '../src/payments/provider.js';

vi.mock('../src/payments/provider.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/payments/provider.js')>();
  return { ...actual, charge: vi.fn(actual.charge) };
});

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
  return { id: invoice.id as number, number: invoice.number as string, order, total: invoice.totalCents as number };
}
type Made = Awaited<ReturnType<typeof newInvoice>>;

const failedLines = () => log.mock.calls.map((call) => call.join(' ')).filter((line) => line.startsWith('payment failed'));

const expectedLine = (invoice: Made, status: string, reference: string) =>
  `payment failed invoice=${invoice.number} order=${invoice.order.id} customer=${invoice.order.customerId}` +
  ` amountCents=${invoice.total} status=${status} reference=${reference}`;

const attempts = async (invoiceId: number) =>
  (
    await app.db.pool.query(
      'SELECT status, amount_cents, provider_reference FROM payments WHERE invoice_id = $1 ORDER BY id',
      [invoiceId],
    )
  ).rows;

/** Neither the card token nor anything the customer told us about themself. */
function expectNothingPrivate(line: string, cardToken: string) {
  for (const secret of [cardToken, ...Object.values(CUSTOMER).filter(Boolean)]) {
    expect(line).not.toContain(String(secret));
  }
}

const REFUSALS = [
  { cardToken: 'tok_declined', status: 'declined', http: 409, code: 'payment_declined' },
  { cardToken: 'tok_error', status: 'error', http: 502, code: 'payment_failed' },
];

describe('the payment failed line', () => {
  for (const { cardToken, status, http, code } of REFUSALS) {
    it(`is written once for a ${status} payment through the API (AC1, AC2, AC4, AC6, AC7)`, async () => {
      const invoice = await newInvoice();
      const response = await app.post(`/api/invoices/${invoice.id}/pay`, { cardToken });
      expect([response.status, response.json.error.code]).toEqual([http, code]);

      const stored = await attempts(invoice.id);
      expect(stored).toEqual([{ status, amount_cents: invoice.total, provider_reference: expect.any(String) }]);
      // Every call, not only the failed lines: no other message may carry the customer's details.
      expect(log.mock.calls).toEqual([[expectedLine(invoice, status, stored[0].provider_reference)]]);
      expectNothingPrivate(failedLines()[0]!, cardToken);
    });

    it(`is written once for a ${status} payment through the web form (AC1, AC2)`, async () => {
      const invoice = await newInvoice();
      const response = await app.form(`/invoices/${invoice.id}/pay`, { cardToken });
      expect(response.status).toBe(http);

      const stored = await attempts(invoice.id);
      expect(log.mock.calls).toEqual([[expectedLine(invoice, status, stored[0].provider_reference)]]);
    });
  }

  it('is not written for a successful payment (AC5)', async () => {
    const invoice = await newInvoice();
    expect((await app.post(`/api/invoices/${invoice.id}/pay`, { cardToken: 'tok_ok' })).status).toBe(200);
    expect(failedLines()).toEqual([]);
  });

  it('is still written when the attempt cannot be recorded', async () => {
    const invoice = await newInvoice();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // NOT VALID: the rows already there are not checked, every new one is refused.
    await app.db.pool.query('ALTER TABLE payments ADD CONSTRAINT refuse_new CHECK (false) NOT VALID');
    try {
      expect((await app.post(`/api/invoices/${invoice.id}/pay`, { cardToken: 'tok_declined' })).status).toBe(500);
    } finally {
      await app.db.pool.query('ALTER TABLE payments DROP CONSTRAINT refuse_new');
    }
    expect(failedLines()).toEqual([expect.stringContaining(`invoice=${invoice.number} `)]);
    expect(await attempts(invoice.id)).toEqual([]);
  });

  it('is written once when the injected provider throws, and nothing is recorded (AC3, AC6)', async () => {
    const invoice = await newInvoice();
    const thrown = new Error('no answer for tok_secret');
    const provider = vi.fn(async (): Promise<never> => {
      throw thrown;
    });

    await expect(payInvoice(app.db.pool, invoice.id, 'tok_secret', provider)).rejects.toBe(thrown);

    expect(provider).toHaveBeenCalledExactlyOnceWith('tok_secret', invoice.total);
    expect(failedLines()).toEqual([expectedLine(invoice, 'no_answer', 'none')]);
    expectNothingPrivate(failedLines()[0]!, 'tok_secret');
    expect(await attempts(invoice.id)).toEqual([]);
  });

  it('leaves the caller the same 500 when the provider throws (AC3, AC7)', async () => {
    const invoice = await newInvoice();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(charge).mockRejectedValueOnce(new Error('no answer'));

    const response = await app.post(`/api/invoices/${invoice.id}/pay`, { cardToken: 'tok_ok' });

    expect(response.status).toBe(500);
    expect(response.json).toEqual({ error: { code: 'internal_error', message: 'Something went wrong' } });
    expect(failedLines()).toEqual([expectedLine(invoice, 'no_answer', 'none')]);
    expect(await attempts(invoice.id)).toEqual([]);
  });
});
