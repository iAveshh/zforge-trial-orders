# Plan: show the delivery address on the invoice (issue-158)

Spec: `zforge-evidence/issue-158/spec.md`. Tier: medium.

The change is one line of rendering in `src/invoices/pages.ts`, plus tests. No new query, migration, route or API change. The tests need the local database and read it from the `ZFORGE_DB_*` variables; do not start services.

All acceptance criteria (1 to 4) are in Task 1.

## Task 1: the address lines below the customer's name (criteria 1 to 4)

Files: `test/invoices.test.ts`, `test/access-pages.test.ts`, `src/invoices/pages.ts`.

### 1.1 Write the failing tests

In `test/invoices.test.ts`, add this import with the other helper imports:

```ts
import { CUSTOMER } from './helpers/fixtures.js';
```

Append at the end of the file (`app`, `productId` and `invoiceFor` are the file's own; a customer is made through the API, as `newOrder` does):

```ts
describe('the address on the invoice page', () => {
  /** What the invoice page shows under "Customer", for an invoice of a new customer. */
  const customerEntry = async (change: Partial<typeof CUSTOMER>) => {
    const customer = (await app.post('/api/customers', { ...CUSTOMER, ...change })).json;
    const order = (await app.post('/api/orders', { customerId: customer.id, note: '' })).json;
    await app.post(`/api/orders/${order.id}/lines`, { productId, quantity: 1 });
    await app.post(`/api/orders/${order.id}/place`);
    const invoice = (await invoiceFor(order.id)).json;
    const page = (await app.get(`/invoices/${invoice.id}`)).text;
    return /<dt>Customer<\/dt>\s*<dd>([\s\S]*?)<\/dd>/.exec(page)![1];
  };

  it('shows the name and each part of the address on its own line', async () => {
    expect(await customerEntry({ addressLine2: 'Unit 4' })).toBe(
      'Harbour Hardware<br>1 Quay Street<br>Unit 4<br>Portmouth PM1 2AB<br>United Kingdom',
    );
  });

  it('leaves no gap for an empty second address line', async () => {
    expect(await customerEntry({ addressLine2: '' })).toBe(
      'Harbour Hardware<br>1 Quay Street<br>Portmouth PM1 2AB<br>United Kingdom',
    );
  });

  it('shows HTML characters in the name and the address as text', async () => {
    expect(await customerEntry({ name: 'Nuts & <Bolts>', addressLine1: '<b>1 "Quay"</b>' })).toBe(
      'Nuts &amp; &lt;Bolts&gt;<br>&lt;b&gt;1 &quot;Quay&quot;&lt;/b&gt;<br>Portmouth PM1 2AB<br>United Kingdom',
    );
  });
});
```

The exact comparison of the whole `<dd>` checks the order, the single `<br>` between parts and that none is before the first or after the last.

In `test/access-pages.test.ts`, in the test `shows the open invoice with no pay form and no pay button`, after the line `expectNoActions(answer.text, 'invoice');`, add (the customers of `setupWorld` have the address of the `CUSTOMER` fixture):

```ts
    expect(answer.text).toContain('<dd>Harbour Hardware<br>1 Quay Street<br>Portmouth PM1 2AB<br>United Kingdom</dd>');
```

The refusal of another customer's invoice needs no new test: `test/access-ownership.test.ts` covers it. It stays unchanged and must stay green.

### 1.2 See them fail

Run: `bash scripts/test.sh`

Expected: fails in the npm tests. Four tests fail because the `<dd>` holds only the name: the three new ones and `shows the open invoice with no pay form and no pay button`. All other tests pass.

### 1.3 Implement

In `src/invoices/pages.ts`, replace the type-only import of the invoice store

```ts
import type { Invoice, Payment } from './store.js';
```

with

```ts
import { customerLines, type Invoice, type Payment } from './store.js';
```

and replace

```ts
        <dd>${customer.name}</dd>
```

(the one under `<dt>Customer</dt>`) with

```ts
        <dd>${customerLines(customer).map((line, index) => html`${index > 0 && html`<br>`}${line}`)}</dd>
```

Each `line` goes through the `html` template, so it is escaped; only the `<br>` is markup. `false` renders as nothing, so there is no `<br>` before the first line. Do not join the lines into one string: it would be escaped.

### 1.4 Verify

Run: `bash scripts/test.sh`

Expected: passes (type check, npm tests including `test/access-ownership.test.ts`, invoice-service tests).

Run: `npm run build`

Expected: passes.

### 1.5 Commit

`feat: show the customer's address on the invoice page (issue-158)`
