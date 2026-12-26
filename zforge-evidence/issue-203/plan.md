# Plan: show how many pieces an invoice covers (issue-203, #203)

Spec: `zforge-evidence/issue-203/spec.md`. One task. Tier: medium.

**Goal:** the invoice page shows the sum of its table's quantities above the table, to staff and to the owning customer.

**Approach:** `invoicePage` sums `order.lines[].quantity` (the list the table is built from) and renders `<p class="count">N pieces</p>` directly before `div.table`, outside the `customerView` condition. No change to routes, services, database, printable invoice, order page, API, README or `docs/api.md`.

The tests use the database from the `ZFORGE_DB_*` variables set for the run; do not start services. If dependencies are missing, run `bash scripts/install.sh` first.

## Task 1: the count line on the invoice page

**Files:**
- Create: `test/invoice-pieces.test.ts`
- Modify: `src/invoices/pages.ts` (function `invoicePage`)

**Criteria:** 1 (first test), 2 (second test), 3 (third test).

- [ ] **Step 1: write the failing tests** in `test/invoice-pieces.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newProduct } from './helpers/orders.js';

let service: Running;
let app: TestApp;
let productId: number;
beforeAll(async () => {
  service = await startInvoiceService();
  app = await startApp({ invoiceServiceUrl: service.url });
  productId = (await newProduct(app, { stock: 100 })).id;
});
afterAll(async () => {
  await app.stop();
  await service.stop();
});

/** An invoice of a new customer's order with one line per quantity. */
const invoiceOf = async (quantities: number[]) => {
  const customerId: number = (await app.post('/api/customers', CUSTOMER)).json.id;
  const order = (await app.post('/api/orders', { customerId, note: '' })).json;
  for (const quantity of quantities) await app.post(`/api/orders/${order.id}/lines`, { productId, quantity });
  await app.post(`/api/orders/${order.id}/place`);
  const id: number = (await app.post(`/api/orders/${order.id}/invoice`)).json.id;
  return { id, customerId };
};

/** The page has exactly this count line, and it comes before the table of products. */
const expectCount = (page: string, text: string) => {
  const paragraph = `<p class="count">${text}</p>`;
  expect(page.split('class="count"')).toHaveLength(2);
  expect(page).toContain(paragraph);
  expect(page.indexOf(paragraph)).toBeLessThan(page.indexOf('<div class="table">'));
};

describe('pieces on the invoice page', () => {
  it('shows the sum of the quantities above the table (AC1)', async () => {
    const invoice = await invoiceOf([5, 7]);
    expectCount((await app.get(`/invoices/${invoice.id}`)).text, '12 pieces');
  });

  it('says 1 piece for a sum of one (AC2)', async () => {
    const invoice = await invoiceOf([1]);
    expectCount((await app.get(`/invoices/${invoice.id}`)).text, '1 piece');
  });

  it('shows the same line to the customer who owns the invoice (AC3)', async () => {
    const invoice = await invoiceOf([2, 1]);
    const accountId = await createAccount(
      app.db.pool,
      'pieces@example.com',
      await hashPassword('customer-secret'),
      'customer',
      invoice.customerId,
    );
    const answer = await send(app, 'GET', `/invoices/${invoice.id}`, await createSession(app.db.pool, accountId));
    expect(answer.status).toBe(200);
    expectCount(answer.text, '3 pieces');
    expectCount((await app.get(`/invoices/${invoice.id}`)).text, '3 pieces'); // staff see the same line
  });
});
```

- [ ] **Step 2: see them fail.** Run `bash scripts/test.sh`. Expected: the type check passes; the three tests in `test/invoice-pieces.test.ts` fail in `expectCount` (the page has no `class="count"`); all other vitest tests pass; the script then stops with a non-zero exit before the Python tests.

- [ ] **Step 3: implement** in `src/invoices/pages.ts`.

After the line `const open = openCents(invoice, paid);` add:

```ts
  const pieces = order.lines.reduce((sum, line) => sum + line.quantity, 0);
```

Between the closing `</dl>` of the customer details and `<div class="table">` add one line:

```ts
      </dl>
      <p class="count">${pieces === 1 ? '1 piece' : `${pieces} pieces`}</p>
      <div class="table">
```

Leave the table and everything else unchanged.

- [ ] **Step 4: see everything pass.** Run `bash scripts/test.sh`. Expected: passes, including the three new tests and the golden copy test in `test/invoices.test.ts`.

- [ ] **Step 5: build.** Run `npm run build`. Expected: passes.

- [ ] **Step 6: commit** `test/invoice-pieces.test.ts` and `src/invoices/pages.ts` with the message `Show how many pieces an invoice covers (#203)`.
