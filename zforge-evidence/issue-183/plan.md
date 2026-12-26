# Plan: warn about unusually large orders (issue-183)

Spec: `zforge-evidence/issue-183/spec.md`. The approved rule is "more than 10 times the largest quantity this customer ordered before". The fixed limit of 1,000 pieces (spec, Alternatives and Open questions) is not built.

No database change, no new dependency, no change to the JSON API, order list, e-mails, invoices or CSV.

Commands (the only ones used): `bash scripts/test.sh` (type check, vitest, invoice service tests; it stops at the first failure) and `npm run build`. The tests read the local database variables (`ZFORGE_DB_*`) from the environment.

## Files

| File | Change |
|------|--------|
| `src/orders/unusual.ts` | new: the pure rule |
| `src/orders/store.ts` | new query `largestEarlierQuantity` |
| `src/orders/routes.ts` | `GET /orders/:id` calls the rule for drafts |
| `src/orders/pages.ts` | `orderPage` renders the warnings above the lines table |
| `src/web/layout.ts` | `.warning` style |
| `README.md` | one line under "How it works" |
| `test/unusual.test.ts` | new: unit tests of the rule |
| `test/order-page-unusual.test.ts` | new: page tests |
| `test/docs.test.ts` | the README states the rule |

## Acceptance criteria to tasks

| Criterion | Task |
|-----------|------|
| 1 warning names code, draft quantity, largest earlier quantity | 1, 2 |
| 2 exactly 10 times shows none (500 none, 501 one) | 1, 2 |
| 3 largest 50, draft 5,000 warns | 2 |
| 4 lines of one product added up, on draft and earlier order; products not added | 1 (draft), 2 (earlier order) |
| 5 largest over all products, also for a never-ordered product | 1, 2 |
| 6 no history, no warning | 1, 2 |
| 7 draft, cancelled and other customers' orders do not count | 2 |
| 8 the draft can still be placed, no extra step | 2 |
| 9 a non-draft order shows no warning | 2 |

## Task 1: the rule

**Files:** create `test/unusual.test.ts`, `src/orders/unusual.ts`.

1. Write the failing test `test/unusual.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { unusualQuantities } from '../src/orders/unusual.js';

const line = (productId: number, quantity: number) => ({ productId, code: `P-${productId}`, quantity });

describe('unusually large quantities of a draft', () => {
  it('names the product, the draft quantity and the largest earlier quantity above 10 times', () => {
    expect(unusualQuantities([line(1, 501)], 50)).toEqual([{ code: 'P-1', quantity: 501, largestBefore: 50 }]);
  });

  it('accepts exactly 10 times and less', () => {
    expect(unusualQuantities([line(1, 500)], 50)).toEqual([]);
    expect(unusualQuantities([line(1, 1)], 50)).toEqual([]);
  });

  it('adds up the lines of one product, and never different products', () => {
    expect(unusualQuantities([line(1, 300), line(2, 400), line(1, 201)], 50)).toEqual([
      { code: 'P-1', quantity: 501, largestBefore: 50 },
    ]);
  });

  it('lists each unusual product once, in the order of its first line', () => {
    expect(unusualQuantities([line(2, 600), line(1, 700), line(2, 1)], 50).map((found) => found.code)).toEqual([
      'P-2',
      'P-1',
    ]);
  });

  it('finds nothing for a customer with no earlier quantity', () => {
    expect(unusualQuantities([line(1, 100_000)], null)).toEqual([]);
  });
});
```

2. Run `bash scripts/test.sh`. Expected: fails in the type check, `src/orders/unusual.js` cannot be found.
3. Implement `src/orders/unusual.ts`:

```ts
import type { OrderLine } from './store.js';

/** A draft quantity is unusually large when it is more than this many times the largest earlier quantity. */
const FACTOR = 10;

export interface UnusualQuantity {
  code: string;
  /** The draft's lines of the product, added up. */
  quantity: number;
  largestBefore: number;
}

/**
 * The products of a draft with an unusually large quantity, in the order of their first line. `largestBefore` is
 * the largest quantity of one product on one earlier order of the customer; null (no earlier order) finds nothing.
 */
export function unusualQuantities(
  lines: Pick<OrderLine, 'productId' | 'code' | 'quantity'>[],
  largestBefore: number | null,
): UnusualQuantity[] {
  if (largestBefore === null) return [];
  const products = new Map<number, { code: string; quantity: number }>();
  for (const { productId, code, quantity } of lines) {
    products.set(productId, { code, quantity: (products.get(productId)?.quantity ?? 0) + quantity });
  }
  return [...products.values()]
    .filter((product) => product.quantity > FACTOR * largestBefore)
    .map((product) => ({ ...product, largestBefore }));
}
```

4. Run `bash scripts/test.sh`. Expected: passes.
5. Commit: `feat(orders): rule for unusually large draft quantities`

## Task 2: the warning on the order page

**Files:** create `test/order-page-unusual.test.ts`; modify `src/orders/store.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`, `src/web/layout.ts`.

1. Write the failing test `test/order-page-unusual.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send } from './helpers/access.js';
import { adminSession, startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newProduct, SHIPMENT } from './helpers/orders.js';

/** The text of each warning on a page. */
const warningsOf = (page: string) => [...page.matchAll(/<p class="warning">([^<]*)<\/p>/g)].map((match) => match[1]);

const warning = (code: string, quantity: number, largest: number) =>
  `Unusually large quantity of ${code}: ${quantity}. The largest quantity this customer ordered before is ${largest}.`;

describe('order page: unusually large quantities on a draft', () => {
  let app: TestApp;
  let box: { id: number; code: string };
  let tape: { id: number; code: string };

  beforeAll(async () => {
    app = await startApp();
    box = await newProduct(app, { stock: 100_000 });
    tape = await newProduct(app, { stock: 100_000 });
  });
  afterAll(async () => {
    await app.stop();
  });

  const newCustomer = async (): Promise<number> => (await app.post('/api/customers', CUSTOMER)).json.id;

  /** A draft of this customer with one line for each [product, quantity]. */
  async function draft(customerId: number, ...lines: [{ id: number }, number][]): Promise<number> {
    const order = (await app.post('/api/orders', { customerId, note: '' })).json;
    for (const [product, quantity] of lines) {
      const added = await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity });
      expect(added.status).toBe(201);
    }
    return order.id;
  }

  async function placed(customerId: number, ...lines: [{ id: number }, number][]): Promise<number> {
    const id = await draft(customerId, ...lines);
    expect((await app.post(`/api/orders/${id}/place`)).status).toBe(200);
    return id;
  }

  const pageOf = async (id: number): Promise<string> => {
    const answer = await app.get(`/orders/${id}`);
    expect(answer.status).toBe(200);
    return answer.text;
  };

  it('warns about 5000 after 50, above the lines table, and the draft can still be placed', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    const id = await draft(customer, [box, 5000]);

    const page = await pageOf(id);
    expect(warningsOf(page)).toEqual([warning(box.code, 5000, 50)]);
    expect(page.indexOf('class="warning"')).toBeLessThan(page.indexOf('<table>'));
    expect(page).toContain(`<form method="post" action="/orders/${id}/place"><button>Place order</button></form>`);

    const answer = await app.form(`/orders/${id}/place`);
    expect(answer.location).toBe(`/orders/${id}`);
    const after = await pageOf(id);
    expect(after).toMatch(/<dt>Status<\/dt>\s*<dd>placed<\/dd>/);
    expect(warningsOf(after)).toEqual([]);
  });

  it('warns above 10 times only', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 500])))).toEqual([]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 501])))).toEqual([warning(box.code, 501, 50)]);
  });

  it('adds up the lines of one product on the draft and on an earlier order, not different products', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 30], [tape, 40], [box, 20]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 300], [box, 200])))).toEqual([]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 300], [tape, 300])))).toEqual([]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 300], [box, 201])))).toEqual([
      warning(box.code, 501, 50),
    ]);
  });

  it('compares a product never ordered with the largest quantity over all products', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    await placed(customer, [box, 5]);
    expect(warningsOf(await pageOf(await draft(customer, [tape, 501])))).toEqual([warning(tape.code, 501, 50)]);
  });

  it('counts shipped orders', async () => {
    const customer = await newCustomer();
    const id = await placed(customer, [box, 50]);
    expect((await app.post(`/api/orders/${id}/ship`, SHIPMENT)).status).toBe(200);
    expect(warningsOf(await pageOf(await draft(customer, [box, 501])))).toEqual([warning(box.code, 501, 50)]);
  });

  it('shows nothing for a customer with no placed or shipped order', async () => {
    const customer = await newCustomer();
    await draft(customer, [box, 1]);
    expect(warningsOf(await pageOf(await draft(customer, [box, 5000])))).toEqual([]);
  });

  it('ignores drafts, cancelled orders and the orders of other customers', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    await draft(customer, [box, 4000]);
    const cancelledDraft = await draft(customer, [box, 4000]);
    expect((await app.post(`/api/orders/${cancelledDraft}/cancel`)).status).toBe(200);
    const cancelled = await placed(customer, [box, 4000]);
    const admin = await adminSession(app);
    expect((await send(app, 'POST', `/api/orders/${cancelled}/cancel`, admin)).status).toBe(200);
    await placed(await newCustomer(), [box, 4000]);

    expect(warningsOf(await pageOf(await draft(customer, [box, 501])))).toEqual([warning(box.code, 501, 50)]);
  });

  it('shows the warning to the customer who views its own draft', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    const id = await draft(customer, [box, 501]);
    const hash = await hashPassword('customer-secret');
    const account = await createAccount(app.db.pool, 'unusual@example.com', hash, 'customer', customer);
    const own = await send(app, 'GET', `/orders/${id}`, await createSession(app.db.pool, account));
    expect(own.status).toBe(200);
    expect(warningsOf(own.text)).toEqual([warning(box.code, 501, 50)]);
  });

  it('shows no warning on a placed order, however large', async () => {
    const customer = await newCustomer();
    await placed(customer, [box, 50]);
    expect(warningsOf(await pageOf(await placed(customer, [box, 5000])))).toEqual([]);
  });
});
```

2. Run `bash scripts/test.sh`. Expected: the type check passes; the tests of `test/order-page-unusual.test.ts` that expect a warning fail with an empty list; the others pass.
3. In `src/orders/store.ts`, add after `listLines`:

```ts
/**
 * The largest quantity of one product (its lines added up) on one placed or shipped order of the customer, the
 * given order left out; null when the customer has no such order.
 */
export async function largestEarlierQuantity(db: Queryable, customerId: number, orderId: number): Promise<number | null> {
  const result = await db.query(
    `SELECT max(quantity) AS quantity FROM (
       SELECT sum(l.quantity) AS quantity FROM order_lines l JOIN orders o ON o.id = l.order_id
       WHERE o.customer_id = $1 AND o.id <> $2 AND o.status IN ('placed', 'shipped')
       GROUP BY o.id, l.product_id
     ) earlier`,
    [customerId, orderId],
  );
  return result.rows[0].quantity;
}
```

(`sum` of integers is bigint; `src/db/pool.ts` already parses bigint to a number.)

4. In `src/orders/routes.ts`, add `largestEarlierQuantity` to the import from `./store.js`, add `import { unusualQuantities } from './unusual.js';`, and in the handler of `GET /orders/:id` replace the final `return` with:

```ts
      const unusual =
        order.status === 'draft'
          ? unusualQuantities(order.lines, await largestEarlierQuantity(pool, order.customerId, order.id))
          : [];
      return { page: orderPage(order, totals, returns, staff, mayCancelPlaced, zone, unusual) };
```

The `assertOrderOf` check stays first, so a customer only reaches its own orders.

5. In `src/orders/pages.ts`, add `import type { UnusualQuantity } from './unusual.js';`, give `orderPage` a last parameter `unusual: UnusualQuantity[] = []`, and insert between the closing `</dl>` of the details and the `<div class="table">` of the lines:

```ts
      ${unusual.map(
        ({ code, quantity, largestBefore }) =>
          html`<p class="warning">Unusually large quantity of ${code}: ${quantity}. The largest quantity this customer ordered before is ${largestBefore}.</p>`,
      )}
```

The sentence stays on one line of the template, so the page holds it as one text.

6. In `src/web/layout.ts`, add to `STYLE` after the `dd` rule:

```css
  .warning { padding: 0.6rem 0.8rem; border: 2px solid #8a5a00; border-radius: 4px; background: #fff4d6; }
```

7. Run `bash scripts/test.sh`. Expected: passes.
8. Run `npm run build`. Expected: passes.
9. Commit: `feat(orders): warn on a draft with an unusually large quantity`

## Task 3: README

**Files:** modify `test/docs.test.ts`, `README.md`.

1. Write the failing test, appended to `test/docs.test.ts`:

```ts
describe('documentation of the unusually large orders', () => {
  it('states the rule of the warning in the README', () => {
    expect(README).toContain('more than 10 times the largest quantity of one product');
  });
});
```

2. Run `bash scripts/test.sh`. Expected: only this new test fails.
3. Under "## How it works", add after the line that starts "A placed order holds the pieces":

```markdown
- The page of a draft warns when the quantity of a product (its lines added up) is more than 10 times the largest quantity of one product on any placed or shipped order of that customer. A customer with no such order gets no warning, and the draft can still be placed.
```

4. Run `bash scripts/test.sh`. Expected: passes.
5. Run `npm run build`. Expected: passes.
6. Commit: `docs: the warning about unusually large quantities`
