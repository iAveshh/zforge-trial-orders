import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { payInvoices } from '../src/invoices/store.js';
import { charge } from '../src/payments/provider.js';
import { send } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newProduct } from './helpers/orders.js';

vi.mock('../src/payments/provider.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/payments/provider.js')>();
  return { ...actual, charge: vi.fn(actual.charge) };
});
const actual = await vi.importActual<typeof import('../src/payments/provider.js')>('../src/payments/provider.js');

let service: Running;
let app: TestApp;
let log: MockInstance<typeof console.log>;

beforeAll(async () => {
  service = await startInvoiceService();
  app = await startApp({ invoiceServiceUrl: service.url });
});
afterAll(async () => {
  await app.stop();
  await service.stop();
});
beforeEach(() => {
  vi.mocked(charge).mockClear().mockImplementation(actual.charge);
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  log.mockRestore();
});

interface Made {
  id: number;
  number: string;
  orderId: number;
  customerId: number;
}

const newCustomer = async () => (await app.post('/api/customers', CUSTOMER)).json.id as number;

/** An invoice of exactly priceCents: no tax, and shipping is free from 10000. */
async function invoiceOf(customerId: number, priceCents = 10000): Promise<Made> {
  const product = await newProduct(app, { priceCents, taxRate: 0, stock: 100 });
  const order = (await app.post('/api/orders', { customerId, note: '' })).json;
  await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
  await app.post(`/api/orders/${order.id}/place`);
  const invoice = (await app.post(`/api/orders/${order.id}/invoice`)).json;
  return { id: invoice.id, number: invoice.number, orderId: order.id, customerId };
}

/** Invoices of one new customer, one per price, in ascending id. */
async function invoices(...prices: number[]) {
  const customerId = await newCustomer();
  const made: Made[] = [];
  for (const price of prices) made.push(await invoiceOf(customerId, price));
  return made;
}
const three = () => invoices(10000, 10000, 10000);
const idsOf = (made: Made[]) => made.map((invoice) => invoice.id);

const payMany = (invoiceIds: unknown, amountCents: unknown, cardToken: unknown = 'tok_ok') =>
  app.post('/api/payments', { cardToken, amountCents, invoiceIds });
const shares = (answer: { json: any }) => answer.json.payments.map((payment: any) => payment.amountCents);
const refusal = (answer: { status: number; json: any }) => [answer.status, answer.json.error.code];

const rows = async (ids: number[]) =>
  (
    await app.db.pool.query(
      `SELECT invoice_id, amount_cents, status, provider_reference FROM payments
       WHERE invoice_id = ANY($1::int[]) ORDER BY invoice_id, id`,
      [ids],
    )
  ).rows;
const succeededSum = async (ids: number[]) =>
  (await rows(ids))
    .filter((row) => row.status === 'succeeded')
    .reduce((sum, row) => sum + Number(row.amount_cents), 0);
const statuses = async (ids: number[]) =>
  (await app.db.pool.query('SELECT status FROM invoices WHERE id = ANY($1::int[]) ORDER BY id', [ids])).rows.map(
    (row) => row.status,
  );
const snapshot = async () => ({
  payments: (await app.db.pool.query('SELECT * FROM payments ORDER BY id')).rows,
  invoices: (await app.db.pool.query('SELECT id, status FROM invoices ORDER BY id')).rows,
});

const failedLines = () => log.mock.calls.map((call) => call.join(' ')).filter((line) => line.startsWith('payment failed'));
const expectedLine = (invoice: Made, amountCents: number, status: string, reference: string) =>
  `payment failed invoice=${invoice.number} order=${invoice.orderId} customer=${invoice.customerId}` +
  ` amountCents=${amountCents} status=${status} reference=${reference}`;

/** Neither the card token nor anything the customer told us about themself. */
function expectNothingPrivate(cardToken: string) {
  expect(failedLines().length).toBeGreaterThan(0);
  for (const line of failedLines()) {
    for (const secret of [cardToken, ...Object.values(CUSTOMER).filter(Boolean)]) {
      expect(line).not.toContain(String(secret));
    }
  }
}

describe('POST /api/payments', () => {
  it('charges once and splits the amount in proportion, in ascending invoice id', async () => {
    const made = await three();
    const [a, b, c] = idsOf(made) as [number, number, number];
    const response = await payMany([c, a, b], 10000);

    expect(response.status).toBe(200);
    expect(response.json).toEqual({
      payments: [
        { invoiceId: a, amountCents: 3334 },
        { invoiceId: b, amountCents: 3333 },
        { invoiceId: c, amountCents: 3333 },
      ],
      invoices: [
        { id: a, paidCents: 3334, status: 'open' },
        { id: b, paidCents: 3333, status: 'open' },
        { id: c, paidCents: 3333, status: 'open' },
      ],
    });
    expect(charge).toHaveBeenCalledExactlyOnceWith('tok_ok', 10000);
    const stored = await rows([a, b, c]);
    expect(stored).toHaveLength(3);
    expect(new Set(stored.map((row) => row.provider_reference)).size).toBe(1);
    expect(await succeededSum([a, b, c])).toBe(10000);

    const rest = await payMany([a, b, c], 20000);
    expect(rest.status).toBe(200);
    expect(rest.json.invoices.map((invoice: any) => [invoice.paidCents, invoice.status])).toEqual(
      Array(3).fill([10000, 'paid']),
    );
    expect(await statuses([a, b, c])).toEqual(['paid', 'paid', 'paid']);
    expect(failedLines()).toEqual([]);
  });

  it('splits by what is still open after an earlier part payment', async () => {
    const ids = idsOf(await invoices(10000, 20000));
    expect((await payMany([ids[0]], 5000)).status).toBe(200);
    expect(shares(await payMany(ids, 5000))).toEqual([1000, 4000]);
  });

  it('lists a share of 0 and does not store it', async () => {
    const ids = idsOf(await invoices(10000, 10000));
    const response = await payMany(ids, 1);
    expect(shares(response)).toEqual([1, 0]);
    expect(await rows(ids)).toHaveLength(1);
  });

  it('refuses input that is not valid, and charges and saves nothing', async () => {
    const [a] = idsOf(await invoices(10000)) as [number];
    const before = await snapshot();
    const bad: [unknown, unknown, unknown][] = [
      [[a], 100, undefined],
      [[a], 100, 5],
      [[a], 100, 'x'.repeat(201)],
      ...[undefined, 0, 1.5, '100', Number.MAX_SAFE_INTEGER + 2].map(
        (amount): [unknown, unknown, unknown] => [[a], amount, 'tok_ok'],
      ),
      ...[undefined, a, [], Array.from({ length: 101 }, (_, i) => i + 1), [a, a], [0], ['1'], [1.5], [2147483648]].map(
        (ids): [unknown, unknown, unknown] => [ids, 100, 'tok_ok'],
      ),
    ];
    for (const [ids, amount, token] of bad) {
      const response = await app.post('/api/payments', { cardToken: token, amountCents: amount, invoiceIds: ids });
      expect(refusal(response), JSON.stringify([ids, amount, token])).toEqual([400, 'invalid_input']);
    }
    expect(charge).not.toHaveBeenCalled();
    expect(await snapshot()).toEqual(before);
  });

  it('refuses in a fixed order, and charges and saves nothing', async () => {
    const [a, b] = idsOf(await invoices(10000, 10000)) as [number, number];
    const [other] = idsOf(await invoices(10000)) as [number];
    const [full, fuller] = idsOf(await invoices(10000, 10000)) as [number, number];
    const [done, part] = idsOf(await invoices(10000, 10000)) as [number, number];
    expect((await payMany([full, fuller], 20000)).status).toBe(200);
    expect((await payMany([done], 10000)).status).toBe(200);
    expect((await payMany([part], 1000)).status).toBe(200);
    vi.mocked(charge).mockClear();
    const before = await snapshot();

    const unknown = Array.from({ length: 100 }, (_, i) => 900_000 + i);
    for (const ids of [unknown, [a, other, 999_999]]) {
      const response = await payMany(ids, 100_000);
      expect(refusal(response)).toEqual([404, 'not_found']);
      expect(response.json.error.message).toBe('Invoice not found');
    }
    const cases: [number[], number, string][] = [
      [[a, other], 100_000, 'mixed_customers'],
      [[a, b], 20001, 'too_much'],
      [[a, b], Number.MAX_SAFE_INTEGER, 'too_much'],
      [[full, fuller], 1, 'too_much'],
      [[full, fuller], 100_000, 'too_much'],
      [[done, part], 1, 'already_paid'],
      [[done, part], 9000, 'already_paid'],
      [[done, part], 9001, 'too_much'],
    ];
    for (const [ids, amount, code] of cases) {
      expect(refusal(await payMany(ids, amount)), `${code} ${amount}`).toEqual([409, code]);
    }
    expect(charge).not.toHaveBeenCalled();
    expect(await snapshot()).toEqual(before);
    expect(failedLines()).toEqual([]);
  });

  for (const { cardToken, status, http, code } of [
    { cardToken: 'tok_declined', status: 'declined', http: 409, code: 'payment_declined' },
    { cardToken: 'tok_error', status: 'error', http: 502, code: 'payment_failed' },
  ]) {
    it(`records a ${status} charge for each share, changes no invoice and writes a line for each`, async () => {
      const made = await three();
      const ids = idsOf(made);
      expect(refusal(await payMany(ids, 10000, cardToken))).toEqual([http, code]);

      const stored = await rows(ids);
      expect(stored.map((row) => [row.invoice_id, row.status])).toEqual(ids.map((id) => [id, status]));
      const reference = stored[0].provider_reference;
      expect(new Set(stored.map((row) => row.provider_reference)).size).toBe(1);
      expect(await statuses(ids)).toEqual(['open', 'open', 'open']);
      expect(await succeededSum(ids)).toBe(0);
      expect(log.mock.calls).toEqual(
        [3334, 3333, 3333].map((amount, i) => [expectedLine(made[i]!, amount, status, reference)]),
      );
      expectNothingPrivate(cardToken);
    });
  }

  it('writes the share of the open cents in the line after a part payment', async () => {
    const made = await invoices(10000, 20000);
    const ids = idsOf(made);
    await payMany([ids[0]], 5000);
    expect((await payMany(ids, 5000, 'tok_declined')).status).toBe(409);
    const reference = (await rows(ids)).find((row) => row.status === 'declined')!.provider_reference;
    expect(failedLines()).toEqual(
      [1000, 4000].map((amount, i) => expectedLine(made[i]!, amount, 'declined', reference)),
    );
    expectNothingPrivate('tok_declined');
  });

  it('writes no line for a share of 0', async () => {
    const made = await invoices(10000, 10000);
    await payMany(idsOf(made), 1, 'tok_declined');
    const [row] = await rows(idsOf(made));
    expect(failedLines()).toEqual([expectedLine(made[0]!, 1, 'declined', row.provider_reference)]);
  });

  it('writes a line for each share when the injected provider throws, and records nothing', async () => {
    const made = await three();
    const ids = idsOf(made);
    const thrown = new Error('no answer for tok_secret');
    const provider = vi.fn(async (): Promise<never> => {
      throw thrown;
    });

    await expect(payInvoices(app.db.pool, 'tok_secret', 10000, ids, provider)).rejects.toBe(thrown);
    expect(provider).toHaveBeenCalledExactlyOnceWith('tok_secret', 10000);
    expect(failedLines()).toEqual([3334, 3333, 3333].map((n, i) => expectedLine(made[i]!, n, 'no_answer', 'none')));
    expectNothingPrivate('tok_secret');

    log.mockClear();
    await expect(payInvoices(app.db.pool, 'tok_secret', 1, ids, provider)).rejects.toBe(thrown);
    expect(failedLines()).toEqual([expectedLine(made[0]!, 1, 'no_answer', 'none')]);
    expect(await rows(ids)).toEqual([]);
    expect(await statuses(ids)).toEqual(['open', 'open', 'open']);
  });

  it('answers 500 when the provider throws, with the same lines', async () => {
    const made = await three();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      vi.mocked(charge).mockRejectedValueOnce(new Error('no answer'));
      expect(refusal(await payMany(idsOf(made), 10000))).toEqual([500, 'internal_error']);
    } finally {
      error.mockRestore();
    }
    expect(failedLines()).toEqual([3334, 3333, 3333].map((n, i) => expectedLine(made[i]!, n, 'no_answer', 'none')));
    expectNothingPrivate('tok_ok');
    expect(await rows(idsOf(made))).toEqual([]);
  });

  it('still writes the lines when the attempt cannot be recorded', async () => {
    const made = await three();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    // NOT VALID: the rows already there are not checked, every new one is refused.
    await app.db.pool.query('ALTER TABLE payments ADD CONSTRAINT refuse_new CHECK (false) NOT VALID');
    try {
      expect((await payMany(idsOf(made), 10000, 'tok_declined')).status).toBe(500);
    } finally {
      await app.db.pool.query('ALTER TABLE payments DROP CONSTRAINT refuse_new');
      error.mockRestore();
    }
    expect(failedLines()).toHaveLength(3);
    expectNothingPrivate('tok_declined');
    expect(await rows(idsOf(made))).toEqual([]);
  });

  it('is refused for a customer and without a session', async () => {
    const [invoice] = (await invoices(10000)) as [Made];
    const hash = await hashPassword('customer-secret');
    const account = await createAccount(app.db.pool, 'payer@example.com', hash, 'customer', invoice.customerId);
    const token = await createSession(app.db.pool, account);
    const body = { cardToken: 'tok_ok', amountCents: 100, invoiceIds: [invoice.id] };

    expect(refusal(await send(app, 'POST', '/api/payments', token, body))).toEqual([403, 'not_allowed']);
    expect(refusal(await send(app, 'POST', '/api/payments', undefined, body))).toEqual([401, 'sign_in_required']);
    expect(await rows([invoice.id])).toEqual([]);
  });
});

describe('the invoice page', () => {
  const amounts = (paid: string, open: string) =>
    new RegExp(`<dt>Paid</dt>\\s*<dd>${paid}</dd>\\s*<dt>Open</dt>\\s*<dd>${open}</dd>`);

  async function viewerOf(customerId: number) {
    const hash = await hashPassword('customer-secret');
    const account = await createAccount(app.db.pool, `viewer-${customerId}@example.com`, hash, 'customer', customerId);
    return createSession(app.db.pool, account);
  }

  it('shows what was paid and what is open, to staff and to the customer', async () => {
    const [invoice] = (await invoices(10000)) as [Made];
    await payMany([invoice.id], 1000);
    const token = await viewerOf(invoice.customerId);

    const staff = (await app.get(`/invoices/${invoice.id}`)).text;
    expect(staff).toMatch(amounts('10\\.00', '90\\.00'));
    expect(staff).toContain('<button>Pay 90.00</button>');
    expect(staff).toContain('10.00, succeeded');

    const own = (await send(app, 'GET', `/invoices/${invoice.id}`, token)).text;
    expect(own).toMatch(amounts('10\\.00', '90\\.00'));
    expect(own).not.toContain('/pay"');

    await payMany([invoice.id], 9000);
    const after = (await app.get(`/invoices/${invoice.id}`)).text;
    expect(after).toMatch(amounts('100\\.00', '0\\.00'));
    expect(after).not.toContain('/pay"');
  });

  it('lists only the share of the invoice itself', async () => {
    const made = await invoices(10000, 20000);
    await payMany(idsOf(made), 3000);
    const [first, second] = await Promise.all(made.map(async (one) => (await app.get(`/invoices/${one.id}`)).text));
    expect(first).toContain('10.00, succeeded');
    expect(first).not.toContain('20.00, succeeded');
    expect(second).toContain('20.00, succeeded');
    expect(second).not.toContain('10.00, succeeded');
  });
});

describe('payments at the same moment', () => {
  beforeEach(() => {
    vi.mocked(charge).mockImplementation(async (cardToken, amountCents) => {
      await new Promise((done) => setTimeout(done, 50));
      return actual.charge(cardToken, amountCents);
    });
  });

  it('takes one of two payments of the full sum with the ids in opposite order', async () => {
    const ids = idsOf(await three());
    const answers = await Promise.all([payMany(ids, 30000), payMany([...ids].reverse(), 30000)]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    expect(await succeededSum(ids)).toBe(30000);
    expect(charge).toHaveBeenCalledTimes(1);
  });

  it('never takes more than is open', async () => {
    const ids = idsOf(await three());
    const answers = await Promise.all(Array.from({ length: 5 }, () => payMany(ids, 8000)));
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 200, 200, 409, 409]);
    for (const answer of answers.filter((one) => one.status === 409)) expect(answer.json.error.code).toBe('too_much');
    expect(await succeededSum(ids)).toBe(24000);
    for (const id of ids) expect(await succeededSum([id])).toBeLessThanOrEqual(10000);
  });

  it('takes turns with a payment of one invoice', async () => {
    const ids = idsOf(await three());
    const answers = await Promise.all([
      app.post(`/api/invoices/${ids[1]}/pay`, { cardToken: 'tok_ok' }),
      payMany(ids, 30000),
    ]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    for (const id of ids) expect(await succeededSum([id])).toBeLessThanOrEqual(10000);
  });
});
