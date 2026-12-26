# Plan: remove a line from a draft order (issue-182)

Spec: `zforge-evidence/issue-182/spec.md`. Tier: medium. No migration, no new dependency.

## Commands

- Tests (type check, all vitest projects, invoice service): `bash scripts/test.sh`
- Build: `npm run build`
- The test database comes from the `ZFORGE_DB_*` variables already set. Do not start services or hard-code values.

The type check runs first, so the new tests call the app over HTTP and import nothing that does not exist yet.

## Acceptance criteria to tasks

| Criterion | Task |
|---|---|
| 1 button per line on a draft, removes that line | 2 |
| 2 no button on other statuses or for a customer | 2 |
| 3 API 200, same shape, others unchanged, totals | 1 (API), 2 (page totals) |
| 4 409 `not_draft`, nothing removed | 1 (API), 2 (form) |
| 5 line of another order or no line: 404 | 1 (API), 2 (form) |
| 6 unknown order: 404 | 1 |
| 7 bad `lineId`: 400 | 1 (API), 2 (form) |
| 8 customer 403 | 3 |
| 9 last line removed, place gives `no_lines` | 1 |
| 10 `docs/api.md` | 4 |

## Task 1: store and API call

Files: create `test/remove-line.test.ts`; change `vitest.config.ts`, `src/orders/input.ts`, `src/orders/store.ts`, `src/orders/routes.ts`.

### 1.1 Failing test

In `vitest.config.ts` add `'remove-line',` to `STAFF_FILES` (criterion 1 names staff and admins). So the tests cancel drafts only: staff may not cancel a placed order.

Create `test/remove-line.test.ts`:

```ts
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, SHIPMENT } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

const read = async (id: number) => (await app.get(`/api/orders/${id}`)).json;
const remove = (orderId: number, lineId: unknown) => app.post(`/api/orders/${orderId}/remove-line`, { lineId });

/** A draft with two lines: 2 pieces at 10.00, then 1 piece at 5.00. */
async function draftWithTwoLines() {
  const kept = await newProduct(app, { priceCents: 1000, taxRate: 2000, stock: 100 });
  const wrong = await newProduct(app, { priceCents: 500, taxRate: 2000, stock: 100 });
  const order = await newOrder(app);
  await app.post(`/api/orders/${order.id}/lines`, { productId: kept.id, quantity: 2 });
  const full = (await app.post(`/api/orders/${order.id}/lines`, { productId: wrong.id, quantity: 1 })).json;
  return { id: order.id as number, keep: full.lines[0], drop: full.lines[1] };
}

describe('removing a line over the API', () => {
  it('removes that line only and answers the order', async () => {
    const { id, keep, drop } = await draftWithTwoLines();
    const response = await remove(id, drop.id);
    expect(response.status).toBe(200);
    expect(response.json.lines).toEqual([keep]);
    expect(response.json).toEqual(await read(id));
  });

  it.each(['placed', 'shipped', 'cancelled'])('refuses a %s order with not_draft and removes nothing', async (status) => {
    const { id, drop } = await draftWithTwoLines();
    if (status === 'cancelled') await app.post(`/api/orders/${id}/cancel`);
    else await app.post(`/api/orders/${id}/place`);
    if (status === 'shipped') await app.post(`/api/orders/${id}/ship`, SHIPMENT);
    const before = await read(id);
    expect(before.status).toBe(status);
    // A line of the order, and a line id that no line has: both answer not_draft.
    for (const lineId of [drop.id, 999999]) {
      const response = await remove(id, lineId);
      expect(response.status).toBe(409);
      expect(response.json.error.code).toBe('not_draft');
    }
    expect(await read(id)).toEqual(before);
  });

  it('answers 404 for a line of another order or of no order, and removes nothing', async () => {
    const mine = await draftWithTwoLines();
    const other = await draftWithTwoLines();
    const before = [await read(mine.id), await read(other.id)];
    for (const lineId of [other.drop.id, 999999]) {
      const response = await remove(mine.id, lineId);
      expect(response.status).toBe(404);
      expect(response.json.error).toEqual({ code: 'not_found', message: 'Line not found' });
    }
    expect([await read(mine.id), await read(other.id)]).toEqual(before);
  });

  it('answers 404 for an unknown order', async () => {
    const response = await remove(999999, 1);
    expect(response.status).toBe(404);
    expect(response.json.error).toEqual({ code: 'not_found', message: 'Order not found' });
  });

  it.each([
    ['missing', undefined],
    ['text', '3'],
    ['a fraction', 1.5],
    ['zero', 0],
    ['negative', -1],
    ['above the largest id', 2147483648],
  ])('refuses a line id that is %s, and removes nothing', async (_name, lineId) => {
    const { id } = await draftWithTwoLines();
    const before = await read(id);
    const response = await remove(id, lineId);
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
    expect(await read(id)).toEqual(before);
  });

  it('leaves a draft with no lines after the last one, which cannot be placed', async () => {
    const { id, keep, drop } = await draftWithTwoLines();
    await remove(id, drop.id);
    const last = await remove(id, keep.id);
    expect(last.status).toBe(200);
    expect(last.json).toMatchObject({ status: 'draft', lines: [] });
    const placed = await app.post(`/api/orders/${id}/place`);
    expect(placed.status).toBe(409);
    expect(placed.json.error.code).toBe('no_lines');
  });

  it('waits for a change of the same order, and refuses when the order is no longer a draft', async () => {
    const { id, drop } = await draftWithTwoLines();
    const client = await app.db.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT status FROM orders WHERE id = $1 FOR UPDATE', [id]);
      await client.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [id]);
      const pending = remove(id, drop.id);
      // Long enough for the request to reach the lock; a later arrival is refused all the same.
      await new Promise((done) => setTimeout(done, 300));
      await client.query('COMMIT');
      const answer = await pending;
      expect(answer.status).toBe(409);
      expect(answer.json.error.code).toBe('not_draft');
      expect((await read(id)).lines).toHaveLength(2);
    } finally {
      client.release();
    }
  });
});
```

Run `bash scripts/test.sh`. Expected: fails in `test/remove-line.test.ts`, because the path does not exist (404 `Page not found`).

Placing takes the same `lockOrder`, so the last test covers the spec's risk of a removal and a placing at the same time.

### 1.2 Implementation

`src/orders/input.ts`, after `readLine`:

```ts
export const readLineId = (fields: Fields) => readWhole(fields, 'lineId', 'Line', { min: 1, max: MAX_ID });
```

`src/orders/store.ts`, after `addLine`:

```ts
export function removeLine(pool: pg.Pool, orderId: number, lineId: number): Promise<Order> {
  return inTransaction(pool, async (client) => {
    if ((await lockOrder(client, orderId)) !== 'draft') {
      throw conflict('not_draft', 'Lines can be removed from a draft order only');
    }
    // Both ids in the condition, so a line of another order is never deleted.
    const result = await client.query('DELETE FROM order_lines WHERE id = $1 AND order_id = $2', [lineId, orderId]);
    if (result.rowCount === 0) throw notFound('Line');
    return getOrder(client, orderId);
  });
}
```

`src/orders/routes.ts`: import `readLineId` from `./input.js` and `removeLine` from `./store.js`. Add after `add`:

```ts
function remove({ pool, id, fields }: Context, read: Fields = fields): Promise<Order> {
  return removeLine(pool, id, readLineId(read));
}
```

and in `orderRoutes`, after the `/api/orders/:id/lines` entry (no `customerAllowed`):

```ts
  {
    method: 'POST',
    path: '/api/orders/:id/remove-line',
    handle: async (context) => ({ json: await remove(context) }),
  },
```

Run `bash scripts/test.sh`. Expected: passes.

Commit: `issue-182: remove a line from a draft order over the API`

## Task 2: form and Remove button

Files: change `test/remove-line.test.ts`, `src/orders/routes.ts`, `src/orders/pages.ts`.

### 2.1 Failing test

Append to `test/remove-line.test.ts`:

```ts
const button = (orderId: number, lineId: number) =>
  `<form method="post" action="/orders/${orderId}/remove-line"><input type="hidden" name="lineId" value="${lineId}"><button>Remove</button></form>`;
const pageOf = async (id: number) => (await app.get(`/orders/${id}`)).text;
const submit = (orderId: number, lineId: string) => app.form(`/orders/${orderId}/remove-line`, { lineId });

describe('removing a line on the order page', () => {
  it('has a Remove button on each line of a draft; pressing it removes that line and shows the order', async () => {
    const { id, keep, drop } = await draftWithTwoLines();
    const before = await pageOf(id);
    expect(before).toContain(button(id, keep.id));
    expect(before).toContain(button(id, drop.id));

    const response = await submit(id, String(drop.id));
    expect(response.status).toBe(303);
    expect(response.location).toBe(`/orders/${id}`);
    expect((await read(id)).lines).toEqual([keep]);
    const after = await pageOf(id);
    expect(after).toContain(button(id, keep.id));
    expect(after).not.toContain(button(id, drop.id));
    // 20.00 goods, 7.50 shipping, 4.00 tax.
    expect(after).toMatch(
      /Net, with shipping<\/dt>\s*<dd>27\.50<\/dd>\s*<dt>Shipping<\/dt>\s*<dd>7\.50<\/dd>\s*<dt>Tax<\/dt>\s*<dd>4\.00<\/dd>\s*<dt>Total<\/dt>\s*<dd>31\.50<\/dd>/,
    );
  });

  it.each(['placed', 'shipped', 'cancelled'])('has no button and refuses the form on a %s order', async (status) => {
    const { id, drop } = await draftWithTwoLines();
    if (status === 'cancelled') await app.post(`/api/orders/${id}/cancel`);
    else await app.post(`/api/orders/${id}/place`);
    if (status === 'shipped') await app.post(`/api/orders/${id}/ship`, SHIPMENT);
    expect(await pageOf(id)).not.toContain('/remove-line');
    const response = await submit(id, String(drop.id));
    expect(response.status).toBe(409);
    expect(response.text).toContain('data-code="not_draft"');
    expect((await read(id)).lines).toHaveLength(2);
  });

  it('refuses a line of another order and a line id that is not a number', async () => {
    const mine = await draftWithTwoLines();
    const other = await draftWithTwoLines();
    for (const lineId of [String(other.drop.id), '999999']) {
      expect((await submit(mine.id, lineId)).status).toBe(404);
    }
    for (const lineId of ['', 'abc', '0', '-1', '1.5', '2147483648']) {
      expect((await submit(mine.id, lineId)).status, lineId).toBe(400);
    }
    expect((await app.form(`/orders/${mine.id}/remove-line`)).status).toBe(400);
    expect((await read(mine.id)).lines).toHaveLength(2);
    expect((await read(other.id)).lines).toHaveLength(2);
  });
});
```

The customer view of a draft is checked in Task 3, which has a customer account.

Run `bash scripts/test.sh`. Expected: fails in the new `describe` (no button; the form path answers 404).

### 2.2 Implementation

`src/orders/routes.ts`: import already has `formWhole`. Do not use `action()`: it passes the form text on unconverted. After the `/orders/:id/lines` entry add:

```ts
  {
    method: 'POST',
    path: '/orders/:id/remove-line',
    handle: async (context) => {
      await remove(context, { lineId: formWhole(context.fields.lineId) });
      return { redirect: `/orders/${context.id}` };
    },
  },
```

`src/orders/pages.ts`, above `orderPage`:

```ts
function removeLineForm(orderId: number, lineId: number): Html {
  return html`<form method="post" action="/orders/${orderId}/remove-line"><input type="hidden" name="lineId" value="${lineId}"><button>Remove</button></form>`;
}
```

In `orderPage`, after `const customerView = ...`:

```ts
  const mayRemove = !customerView && order.status === 'draft';
```

In the line table add, after the `Unit price` header, `${mayRemove && html`<th></th>`}`, and after the unit price cell of each row, `${mayRemove && html`<td>${removeLineForm(order.id, line.id)}</td>`}`. Do not wrap the form in `<div class="actions">`.

Run `bash scripts/test.sh`. Expected: passes.

Commit: `issue-182: Remove button for each line of a draft`

## Task 3: a customer cannot remove a line

Files: change `test/access-customer.test.ts`.

The access gate already refuses every route without `customerAllowed`, so these checks pass as soon as they are written. There is no failing run; they guard criteria 2 and 8. No source change.

In the test `answers 403 not_allowed to the named writes`, inside `for (const order of [a.draft, b.draft])`, first read the order's real line, so that a wrong removal changes the row counts:

```ts
      const { rows } = await app.db.pool.query('SELECT id FROM order_lines WHERE order_id = $1', [order]);
      const lineId = rows[0].id as number;
```

and add to that `calls.push`:

```ts
        ['POST', `/api/orders/${order}/remove-line`, { lineId }],
```

Add a test after it (the form answers an HTML page, so it is not part of the JSON loop):

```ts
  it('gives a customer no Remove button, and answers the remove-line form 403', async () => {
    const { app, a } = world;
    const before = await rowCounts(app);
    const page = await send(app, 'GET', `/orders/${a.draft}`, a.token);
    expect(page.status).toBe(200);
    expect(page.text).not.toContain('/remove-line');
    const { rows } = await app.db.pool.query('SELECT id FROM order_lines WHERE order_id = $1', [a.draft]);
    const answer = await send(app, 'POST', `/orders/${a.draft}/remove-line`, a.token, { lineId: rows[0].id });
    expect(refusedNotAllowed(answer, 'POST')).toBe(true);
    expect(await rowCounts(app)).toEqual(before);
  });
```

Run `bash scripts/test.sh`. Expected: passes.

Commit: `issue-182: check that a customer cannot remove a line`

## Task 4: documentation

Files: change `test/docs.test.ts`, `docs/api.md`.

### 4.1 Failing test

Append to `test/docs.test.ts`:

```ts
describe('documentation of removing a line', () => {
  const call = '`POST /api/orders/:id/remove-line`';
  const lineStarting = (start: string) => API.split('\n').find((line) => line.startsWith(start)) ?? '';

  it('describes the call and names it in its error rows', () => {
    expect(lineStarting(`| ${call} |`)).toContain('"lineId": 3');
    for (const code of ['invalid_input', 'too_large', 'foreign_origin', 'not_found', 'not_draft', 'internal_error']) {
      expect(lineStarting(`| \`${code}\` |`), code).toContain(call);
    }
    expect(lineStarting('| `not_found` |')).toContain(`${call} (order or line)`);
  });
});
```

Run `bash scripts/test.sh`. Expected: fails in this test only.

### 4.2 Implementation

In `docs/api.md`:

1. Orders table, after the `POST /api/orders/:id/lines` row:

   ```
   | `POST /api/orders/:id/remove-line` | `{ "lineId": 3 }` | removes one line from a draft and answers 200 with the order. `lineId` is the id of a line as shown in the order's `lines`. An order that is not a draft answers 409 `not_draft`; an unknown order, or a line that is not on this order, answers 404 `not_found` |
   ```

2. Error rows: add `` `POST /api/orders/:id/remove-line` `` after `` `POST /api/orders/:id/lines` `` in `invalid_input`, `too_large`, `foreign_origin` and `internal_error`; add `` `POST /api/orders/:id/remove-line` (order or line) `` in `not_found`.
3. In the `not_found` row, change the first sentence to "The customer, product, price list, order, order line, invoice, return or e-mail named does not exist."
4. Replace the `not_draft` row with:

   ```
   | `not_draft` | 409 | Lines are added to or removed from an order that is not a draft. | `POST /api/orders/:id/lines`, `POST /api/orders/:id/remove-line` |
   ```

Run `bash scripts/test.sh`. Expected: passes. Then run `npm run build`. Expected: passes.

Commit: `issue-182: document removing a line`
