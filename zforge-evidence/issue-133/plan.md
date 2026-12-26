# Plan: log each failed payment (issue-133, #133)

Spec: `zforge-evidence/issue-133/spec.md`. Tier: medium.

All runs use `bash scripts/test.sh` (type check, vitest, invoice service tests). The database comes from the `ZFORGE_DB_*` variables the run sets; start no service and hard-code no value. No migration, configuration or dependency change. `src/invoices/routes.ts`, `src/app.ts` and the request log stay as they are.

## Task 1: log a declined and an `error` answer (AC1, AC2, AC4, AC5, AC6, AC7)

Files: new `test/payment-failed-log.test.ts`, `src/invoices/store.ts`.

### 1.1 Failing test first

Create `test/payment-failed-log.test.ts`:

```ts
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newProduct, placedOrder } from './helpers/orders.js';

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
      expect(failedLines()).toEqual([expectedLine(invoice, status, stored[0].provider_reference)]);
      expectNothingPrivate(failedLines()[0]!, cardToken);
    });

    it(`is written once for a ${status} payment through the web form (AC1, AC2)`, async () => {
      const invoice = await newInvoice();
      const response = await app.form(`/invoices/${invoice.id}/pay`, { cardToken });
      expect(response.status).toBe(http);

      const stored = await attempts(invoice.id);
      expect(failedLines()).toEqual([expectedLine(invoice, status, stored[0].provider_reference)]);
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
});
```

Run `bash scripts/test.sh`. Expected: fails. The four declined/error tests and the "cannot be recorded" test find no line; the success test passes.

### 1.2 Implement

In `payInvoice` (`src/invoices/store.ts`), replace the line `const attempt = await charge(cardToken, invoice.totalCents);` with:

```ts
    // Read before the provider is asked, on this transaction's client and without locking the order.
    const order = await client.query('SELECT customer_id AS "customerId" FROM orders WHERE id = $1', [invoice.orderId]);
    const customerId: number = order.rows[0].customerId;
    const attempt = await charge(cardToken, invoice.totalCents);
    // Written before the attempt is recorded, so that it is there even when recording fails.
    if (attempt.status !== 'succeeded') logFailedPayment(invoice, customerId, attempt.status, attempt.reference);
```

Add above `payInvoice`:

```ts
/** The line support searches for. Ids only: never the card token, a name or an address. */
function logFailedPayment(invoice: Invoice, customerId: number, status: string, reference: string): void {
  console.log(
    `payment failed invoice=${invoice.number} order=${invoice.orderId} customer=${customerId}` +
      ` amountCents=${invoice.totalCents} status=${status} reference=${reference}`,
  );
}
```

Run `bash scripts/test.sh`. Expected: passes, including the existing payment tests in `test/invoices.test.ts` (AC7).

Commit: `feat: log each declined or failed payment (issue-133)`

## Task 2: log a provider call that throws (AC3, AC6)

Files: `test/payment-failed-log.test.ts`, `src/invoices/store.ts`.

### 2.1 Failing test first

In `test/payment-failed-log.test.ts` add these imports and the mock below the imports. The mock passes every call to the real stand-in unless a test says otherwise, so the tests of task 1 are unaffected.

```ts
import { payInvoice } from '../src/invoices/store.js';
import { charge } from '../src/payments/provider.js';

vi.mock('../src/payments/provider.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/payments/provider.js')>();
  return { ...actual, charge: vi.fn(actual.charge) };
});
```

Add inside the `describe`:

```ts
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
```

Run `bash scripts/test.sh`. Expected: fails, first in the type check (`payInvoice` takes 3 arguments).

### 2.2 Implement

In `src/invoices/store.ts`:

1. Change the provider import to `import { charge, type Charge, type PaymentStatus } from '../payments/provider.js';`.
2. Add the parameter, as `refundReturn` has `refundFn`:

```ts
export async function payInvoice(
  pool: pg.Pool,
  id: number,
  cardToken: string,
  chargeFn: (cardToken: string, amountCents: number) => Promise<Charge> = charge,
): Promise<{ invoice: Invoice; payment: Payment }> {
```

3. Replace `const attempt = await charge(cardToken, invoice.totalCents);` with:

```ts
    let attempt: Charge;
    try {
      attempt = await chargeFn(cardToken, invoice.totalCents);
    } catch (error) {
      // The error's text stays out of the line: it could hold the card token.
      logFailedPayment(invoice, customerId, 'no_answer', 'none');
      throw error;
    }
```

Run `bash scripts/test.sh`. Expected: passes.

Commit: `feat: log a payment whose provider call throws (issue-133)`

## Task 3: README note

File: `README.md`. This is a documentation line, so it has no test of its own.

Under "How it works", directly after the bullet "Each answered request writes one JSON log line to standard output with pino 10.4.0.", add:

```markdown
- A payment that is declined, fails at the provider or gets no answer also writes one plain text line to standard output, such as `payment failed invoice=INV-2026-00001 order=12 customer=3 amountCents=12500 status=declined reference=pay_<uuid>`. `status` is `declined`, `error` or `no_answer` (then `reference=none`). The line holds no card token, name, email or address.
```

Run `bash scripts/test.sh`. Expected: passes. Run `npm run build`. Expected: passes.

Commit: `docs: note the payment failed log line (issue-133)`

## Acceptance criteria

| AC | Where |
| --- | --- |
| 1 declined, one line, API and web form | Task 1 |
| 2 `error`, one line | Task 1 |
| 3 provider throws | Task 2 |
| 4 fields match invoice and attempt | Task 1 (exact line compared with the stored reference) |
| 5 success writes none | Task 1 |
| 6 no token or personal data | Tasks 1 and 2 |
| 7 responses and attempts unchanged | Tasks 1 and 2, and the existing tests in `test/invoices.test.ts` |
