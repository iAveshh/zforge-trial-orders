# Plan: Reserve stock when an order is placed (issue-130)

Spec: `zforge-evidence/issue-130/spec.md`. Tier: high.

## Ground rules

- Project commands: only `bash scripts/test.sh` (type check, all tests) and `npm run build`; run `bash scripts/install.sh` once first if dependencies are missing. Single test files are not run on their own.
- The tests read the database from `ZFORGE_DB_URL`. Do not start a database or hard-code its address.
- No migration. Reserved pieces are always computed from the orders.
- `sum()` of a `bigint` is `numeric` in Postgres, which `pg` returns as text. Every new sum must reach JavaScript as `bigint` (see `src/db/pool.ts`).
- Lock order: order row, then product rows (by id), then `product_stock` rows (by product id, then warehouse id). Only placing and transfers take the product lock; shipping, cancelling, counting and returns are not changed.
- Deliberate addition to the spec: the spec names only the lock on `product_stock` rows. Placing and transfers also lock the product rows first, because a stock row created after the lock statement is visible to the later read but is not locked.

## Task 1: `available` in the products API and page (criteria 1, 2)

Files: new `src/orders/reserved.ts`, `src/products/store.ts`, `src/products/routes.ts`, new `test/reservation.test.ts`, `test/low-stock.test.ts`.

1. Failing test. Create `test/reservation.test.ts`:

```ts
import { afterEach, describe, expect, it } from 'vitest';
import { send } from './helpers/access.js';
import { adminSession, startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, SHIPMENT, warehouseIdNamed } from './helpers/orders.js';

let app: TestApp;
afterEach(() => app.stop());

async function draft(lines: [number, number][]): Promise<number> {
  const order = await newOrder(app);
  for (const [productId, quantity] of lines) {
    expect((await app.post(`/api/orders/${order.id}/lines`, { productId, quantity })).status).toBe(201);
  }
  return order.id;
}

const place = (orderId: number) => app.post(`/api/orders/${orderId}/place`);

async function placed(lines: [number, number][]) {
  const response = await place(await draft(lines));
  expect(response.status).toBe(200);
  return response.json;
}

const cancel = async (orderId: number) =>
  send(app, 'POST', `/api/orders/${orderId}/cancel`, await adminSession(app));

async function listed(productId: number): Promise<{ stock: number; available: number }> {
  const products = (await app.get('/api/products')).json.products;
  return products.find((product: { id: number }) => product.id === productId);
}

async function count(productId: number, warehouseName: string, quantity: number): Promise<void> {
  const warehouseId = await warehouseIdNamed(app.db.pool, warehouseName);
  expect((await app.post(`/api/products/${productId}/stock`, { warehouseId, quantity })).status).toBe(200);
}

describe('available stock', () => {
  it('subtracts the lines of placed orders only, in the API and on the page', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 20 });
    expect(product.available).toBe(20);
    await draft([[product.id, 1]]);
    const cancelled = await placed([[product.id, 2]]);
    expect((await cancel(cancelled.id)).status).toBe(200);
    const shipped = await placed([[product.id, 3]]);
    expect((await app.post(`/api/orders/${shipped.id}/ship`, SHIPMENT)).status).toBe(200);
    await placed([[product.id, 4], [product.id, 1]]);

    expect(await listed(product.id)).toMatchObject({ stock: 17, available: 12 });
    const page = (await app.get('/products')).text;
    expect(page).toContain('<th class="number">Available</th>');
    const row = page.match(new RegExp(`<td>${product.code}</td>[\\s\\S]*?</tr>`))![0];
    expect(row).toMatch(/<td class="number">17<\/td>\s*<td class="number">12<\/td>/);
  });

  it('accepts a count below the reserved pieces and shows a negative number', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 5 });
    await placed([[product.id, 5]]);
    await count(product.id, 'Main', 1);

    expect(await listed(product.id)).toMatchObject({ stock: 1, available: -4 });
    expect((await app.get('/products')).text).toContain('<td class="number">-4</td>');
  });
});
```

In `test/low-stock.test.ts`, test `keeps the product fields unchanged and adds no low-stock field`, add `'available'` to the expected list of keys (it matches the keys of a product exactly).
2. Run `bash scripts/test.sh`. Expected: fails in `test/reservation.test.ts` (`available` is undefined) and in that test of `test/low-stock.test.ts`.
3. Implement. `src/orders/reserved.ts`:

```ts
/**
 * The lines that hold stock: those of placed orders. Reserved pieces are the sum of their quantities,
 * computed from the orders and never stored. Use as `FROM ${PLACED_LINES}`; `o` is the order, `l` the line.
 */
export const PLACED_LINES = `order_lines l JOIN orders o ON o.id = l.order_id AND o.status = 'placed'`;
```

In `src/products/store.ts`: import `PLACED_LINES` from `../orders/reserved.js`; add `available: number;` (comment: "Stock over all warehouses minus the pieces of placed orders; can be negative.") to `Product`; in `COLUMNS` add after the `stock` expression (one statement, so both numbers come from one snapshot):

```sql
  coalesce((SELECT sum(ps.quantity) FROM product_stock ps WHERE ps.product_id = products.id), 0)
    - coalesce((SELECT sum(l.quantity) FROM ${PLACED_LINES} WHERE l.product_id = products.id), 0) AS available,
```

In `src/products/routes.ts` add `<th class="number">Available</th>` after the Stock header and `<td class="number">${product.available}</td>` after the Stock cell.
4. Run `bash scripts/test.sh`. Expected: passes. Run `npm run build`. Expected: passes.
5. Commit: `Show the available stock of each product`.

## Task 2: placing needs free stock (criteria 3-8, 10, 11)

Files: `src/orders/store.ts`, `test/reservation.test.ts`, `test/order-warehouse.test.ts`, `test/orders.test.ts`, `test/emails.test.ts`, `test/product-stock.test.ts`.

1. Failing tests. Append to `test/reservation.test.ts`:

```ts
async function warehouse(name: string): Promise<number> {
  const response = await app.post('/api/warehouses', { name, city: 'Harwick' });
  expect(response.status).toBe(201);
  return response.json.id;
}

/** The order is refused with this message, and nothing of the placing is saved. */
async function expectRefused(orderId: number, message: string): Promise<void> {
  const response = await place(orderId);
  expect(response.status).toBe(409);
  expect(response.json.error).toEqual({ code: 'not_enough_stock', message });
  const row = await app.db.pool.query(
    'SELECT status, placed_at, delivery_date, warehouse_id FROM orders WHERE id = $1',
    [orderId],
  );
  expect(row.rows[0]).toEqual({ status: 'draft', placed_at: null, delivery_date: null, warehouse_id: null });
  const emails = await app.db.pool.query('SELECT count(*)::int AS n FROM emails WHERE order_id = $1', [orderId]);
  expect(emails.rows[0].n).toBe(0);
}

/** Waits until `n` statements of the test database wait for a lock. */
async function waiting(n: number): Promise<void> {
  for (let attempt = 0; attempt < 500; attempt++) {
    const result = await app.db.pool.query(
      `SELECT count(*)::int AS n FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND datname = current_database()`,
    );
    if (result.rows[0].n >= n) return;
    await new Promise((done) => setTimeout(done, 10));
  }
  throw new Error(`no ${n} statements waited for a lock`);
}

/** Holds every stock row of the product until the returned function is called. */
async function holdStock(productId: number) {
  const holder = await app.db.pool.connect();
  await holder.query('BEGIN');
  await holder.query('SELECT 1 FROM product_stock WHERE product_id = $1 FOR UPDATE', [productId]);
  return async () => {
    await holder.query('COMMIT');
    holder.release();
  };
}

describe('placing reserves stock', () => {
  it('refuses a need above what is available, lines of one product added up', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 5 });
    await placed([[product.id, 3]]);
    await expectRefused(
      await draft([[product.id, 2], [product.id, 1]]),
      `Not enough stock of ${product.code}: 2 available, 3 needed`,
    );
  });

  it('refuses a product that no single warehouse covers, though the total does', async () => {
    app = await startApp();
    await warehouse('East');
    const product = await newProduct(app, { stock: 3 });
    await count(product.id, 'East', 3);
    await expectRefused(
      await draft([[product.id, 5]]),
      `Not enough stock of ${product.code}: at most 3 free in one warehouse, 5 needed`,
    );
  });

  it('refuses an order that no warehouse covers as a whole', async () => {
    app = await startApp();
    await warehouse('East');
    const first = await newProduct(app, { stock: 5 });
    const second = await newProduct(app, { stock: 0 });
    await count(second.id, 'East', 5);
    await expectRefused(
      await draft([[first.id, 2], [second.id, 2]]),
      'No warehouse has enough free stock for the whole order',
    );
  });

  it('chooses the first warehouse by name whose free stock covers the order', async () => {
    app = await startApp();
    await warehouse('east');
    const product = await newProduct(app, { stock: 10 });
    await count(product.id, 'east', 5);
    expect((await placed([[product.id, 4]])).warehouseName).toBe('east');
    expect((await placed([[product.id, 4]])).warehouseName).toBe('Main');
  });

  it('frees the pieces of a cancelled order for another one', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 2 });
    const first = await placed([[product.id, 2]]);
    const second = await draft([[product.id, 2]]);
    await expectRefused(second, `Not enough stock of ${product.code}: 0 available, 2 needed`);
    expect((await cancel(first.id)).status).toBe(200);
    expect((await listed(product.id)).available).toBe(2);
    expect((await place(second)).status).toBe(200);
  });

  it('lets shipping lower the stock of the warehouse and leave available as it was', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 5 });
    const order = await placed([[product.id, 2]]);
    expect(await listed(product.id)).toMatchObject({ stock: 5, available: 3 });
    expect((await app.post(`/api/orders/${order.id}/ship`, SHIPMENT)).status).toBe(200);
    expect(await listed(product.id)).toMatchObject({ stock: 3, available: 3 });
  });

  it('counts a shortfall in one warehouse against what the others have free', async () => {
    app = await startApp();
    await warehouse('East');
    const product = await newProduct(app, { stock: 5 });
    expect((await placed([[product.id, 5]])).warehouseName).toBe('Main');
    await count(product.id, 'East', 3);
    await count(product.id, 'Main', 1);
    expect((await listed(product.id)).available).toBe(-1);
    await expectRefused(
      await draft([[product.id, 2]]),
      `Not enough stock of ${product.code}: 0 available, 2 needed`,
    );
  });

  it('places only one of two orders for the last pieces at the same moment', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 1 });
    const orders = [await draft([[product.id, 1]]), await draft([[product.id, 1]])];
    const release = await holdStock(product.id);
    const responses = orders.map((id) => place(id));
    try {
      await waiting(2);
    } finally {
      await release();
    }
    const results = await Promise.all(responses);
    expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(results.find((response) => response.status === 409)!.json.error.code).toBe('not_enough_stock');
    expect((await listed(product.id)).available).toBe(0);
  });

  it('places two orders naming two products in opposite order without a deadlock', async () => {
    app = await startApp();
    const first = await newProduct(app, { stock: 100 });
    const second = await newProduct(app, { stock: 100 });
    for (let round = 0; round < 10; round++) {
      const a = await draft([[first.id, 1], [second.id, 1]]);
      const b = await draft([[second.id, 1], [first.id, 1]]);
      const results = await Promise.all([place(a), place(b)]);
      expect(results.map((response) => response.status)).toEqual([200, 200]);
    }
  });
});
```

2. Change the existing tests that rely on placing beyond stock:
   - `test/order-warehouse.test.ts`: replace the test `picks the first warehouse by name when none holds the whole order, and reserves nothing` with `refuses to place when no warehouse holds the whole order` (same setup: Main 3, East 1, order of 5): expect 409, code `not_enough_stock`, message `Not enough stock of ${product.code}: 4 available, 5 needed`, and quantities still `{ Main: 3, East: 1 }`. Change the comment `placing reserved nothing` to `a count may fall below the reserved pieces`.
   - `test/orders.test.ts`, `ships nothing when one product is short`: create `short` with `stock: 2`; after placing, `const main = await warehouseIdNamed(app.db.pool, 'Main')` and `await app.post(`/api/products/${short.id}/stock`, { warehouseId: main, quantity: 1 })`; the ship call and assertions stay. Add `warehouseIdNamed` to the helper import.
   - `test/orders.test.ts`, `ships only one of two orders for the last item at the same moment`: create the product with `stock: 2`, place both orders, set the Main count to 1 the same way, then keep the ship calls and assertions.
   - `test/emails.test.ts`, `saves no shipped e-mail when there is not enough stock to ship`: create the product with `stock: 2`, place for 2, set the Main count to 1 the same way (import `warehouseIdNamed`), keep the rest.
   - `test/product-stock.test.ts`: change `placing reserved nothing` in the comment to `a count may fall below the reserved pieces`.
3. Run `bash scripts/test.sh`. Expected: the new refusal and same-moment tests and the replaced warehouse test fail; the other changed tests pass.
4. Implement in `src/orders/store.ts` (import `PLACED_LINES` from `./reserved.js`). Replace `chooseWarehouse` and its comment:

```ts
/** One product of an order in one warehouse, at the moment of placing. */
interface Supply {
  code: string;
  needed: number;
  warehouseId: number;
  free: number;
  available: number;
}

/**
 * Locks the products of the order and their stock rows in all warehouses until the transaction ends, so that
 * two placings cannot take the same pieces. The product lock also covers a product whose stock row in a
 * warehouse does not exist yet. Product then warehouse order, as shipments and returns take the rows.
 */
async function lockStockOf(client: pg.PoolClient, orderId: number): Promise<void> {
  const products = 'SELECT product_id FROM order_lines WHERE order_id = $1';
  await client.query(`SELECT id FROM products WHERE id IN (${products}) ORDER BY id FOR NO KEY UPDATE`, [orderId]);
  await client.query(
    `SELECT 1 FROM product_stock WHERE product_id IN (${products}) ORDER BY product_id, warehouse_id FOR UPDATE`,
    [orderId],
  );
}

/**
 * The warehouse an order ships from: the first by name, letter case ignored, whose free stock covers every
 * product of the order (the lines of one product added up). Each need must also be within what is available
 * over all warehouses. Call after lockStockOf: this is a later statement, so it sees what was committed.
 */
async function chooseWarehouse(client: pg.PoolClient, orderId: number): Promise<number> {
  const result = await client.query<Supply>(
    `WITH needed AS (
       SELECT product_id, sum(quantity) AS quantity FROM order_lines WHERE order_id = $1 GROUP BY product_id
     ), reserved AS (
       SELECT o.warehouse_id, l.product_id, sum(l.quantity) AS quantity FROM ${PLACED_LINES}
       WHERE l.product_id IN (SELECT product_id FROM needed) GROUP BY o.warehouse_id, l.product_id
     )
     SELECT p.code, n.quantity AS needed, w.id AS "warehouseId",
       coalesce(ps.quantity, 0) - coalesce(r.quantity, 0) AS free,
       (coalesce((SELECT sum(s.quantity) FROM product_stock s WHERE s.product_id = p.id), 0)
         - coalesce((SELECT sum(x.quantity) FROM reserved x WHERE x.product_id = p.id), 0))::bigint AS available
     FROM needed n
     JOIN products p ON p.id = n.product_id
     CROSS JOIN warehouses w
     LEFT JOIN product_stock ps ON ps.warehouse_id = w.id AND ps.product_id = p.id
     LEFT JOIN reserved r ON r.warehouse_id = w.id AND r.product_id = p.id
     ORDER BY p.code, lower(w.name), w.id`,
    [orderId],
  );
  const rows = result.rows;
  if (rows.length === 0) throw conflict('no_warehouse', 'There is no warehouse to ship from');
  const refuse = (message: string) => conflict('not_enough_stock', message);

  const over = rows.find((row) => row.needed > row.available);
  if (over) {
    throw refuse(`Not enough stock of ${over.code}: ${Math.max(0, over.available)} available, ${over.needed} needed`);
  }
  // A Set keeps the order of the rows, so the warehouses stay in name order.
  const warehouses = new Set(rows.map((row) => row.warehouseId));
  for (const warehouseId of warehouses) {
    if (rows.every((row) => row.warehouseId !== warehouseId || row.free >= row.needed)) return warehouseId;
  }
  for (const { code, needed } of rows) {
    const most = Math.max(...rows.filter((row) => row.code === code).map((row) => row.free));
    if (most < needed) {
      throw refuse(`Not enough stock of ${code}: at most ${Math.max(0, most)} free in one warehouse, ${needed} needed`);
    }
  }
  throw refuse('No warehouse has enough free stock for the whole order');
}
```

In `placeOrder`, call `await lockStockOf(client, id);` after the `no_lines` check and before `chooseWarehouse`.
5. Run `bash scripts/test.sh`. Expected: passes. If another existing test fails only because a placing is now refused with `not_enough_stock`, raise that test's product `stock` to cover the pieces it places, without changing its assertions about behaviour (adjust an asserted stock number by the same amount). Run `npm run build`. Expected: passes.
6. Commit: `Refuse to place an order without free stock`.

## Task 3: transfers move free pieces only (criterion 9)

Files: `src/transfers/store.ts`, `test/reservation.test.ts`, `test/transfers.test.ts`.

1. Failing tests. Append to `test/reservation.test.ts`:

```ts
describe('transfers move free pieces only', () => {
  const move = (productId: number, fromWarehouseId: number, toWarehouseId: number, quantity: number) =>
    app.post('/api/transfers', { productId, fromWarehouseId, toWarehouseId, quantity });

  it('refuses more than the free pieces and changes nothing', async () => {
    app = await startApp();
    const north = await warehouse('North');
    const product = await newProduct(app, { stock: 5 });
    await placed([[product.id, 3]]);
    const main = await warehouseIdNamed(app.db.pool, 'Main');

    const refused = await move(product.id, main, north, 3);
    expect(refused.status).toBe(409);
    expect(refused.json.error).toEqual({
      code: 'not_enough_stock',
      message: `Not enough stock of ${product.code} in Main: 2 left, 3 needed`,
    });
    expect(await listed(product.id)).toMatchObject({ stock: 5, available: 2 });
    expect((await move(product.id, main, north, 2)).status).toBe(201);

    await count(product.id, 'Main', 1);
    const short = await move(product.id, main, north, 1);
    expect(short.json.error.message).toBe(`Not enough stock of ${product.code} in Main: 0 left, 1 needed`);
  });

  it('never leaves reserved pieces uncovered when a transfer races a placing', async () => {
    app = await startApp();
    const north = await warehouse('North');
    const product = await newProduct(app, { stock: 5 });
    const orderId = await draft([[product.id, 5]]);
    const main = await warehouseIdNamed(app.db.pool, 'Main');
    const release = await holdStock(product.id);
    const placing = place(orderId);
    const transfer = move(product.id, main, north, 5);
    try {
      await waiting(2);
    } finally {
      await release();
    }
    const [placedResponse, moved] = await Promise.all([placing, transfer]);

    expect(placedResponse.status).toBe(200);
    // Either the placing came first and holds Main, or the transfer did and the order ships from North.
    expect(moved.status).toBe(placedResponse.json.warehouseName === 'Main' ? 409 : 201);
  });
});
```

2. In `test/transfers.test.ts` rename `lets a shipment and a transfer race for the same stock in Main: one wins and the totals agree` to `ships the reserved pieces and refuses a transfer of them at the same moment`. Replace everything from the comment `// Main holds 5 for two claims of 5` through the end of the if/else with:

```ts
    // The order holds all 5 pieces of Main, so the transfer finds none free, before or after the shipment.
    expect([shipment.status, transfer.status]).toEqual([200, 409]);
    expect(transfer.json.error.code).toBe('not_enough_stock');
    expect(await total(sold.id)).toBe(before - 5);
    expect(await countOf(sold.id, north)).toBe(0);
```

Keep the `negativeRows` assertion.
3. Run `bash scripts/test.sh`. Expected: the first new test fails (the transfer of 3 answers 201).
4. Implement in `src/transfers/store.ts` (import `PLACED_LINES` from `../orders/reserved.js`). As the first statement of the transaction:

```ts
      // The same product lock as placing takes, before the stock rows.
      await client.query('SELECT id FROM products WHERE id = $1 FOR NO KEY UPDATE', [productId]);
```

After `const source = countOf(fromWarehouseId);` replace the source check:

```ts
      // A later statement than the lock, so it sees every placing that held the rows before.
      const reserved: number = (
        await client.query(
          `SELECT coalesce(sum(l.quantity), 0) AS reserved FROM ${PLACED_LINES}
           WHERE l.product_id = $1 AND o.warehouse_id = $2`,
          [productId, fromWarehouseId],
        )
      ).rows[0].reserved;
      const free = source - reserved;
      if (free < quantity) {
```

and in the message use `${Math.max(0, free)} left`. Update the function comment: only free pieces (not held by a placed order) move. The warehouse page form uses the same function.
5. Run `bash scripts/test.sh`. Expected: passes. Run `npm run build`. Expected: passes.
6. Commit: `Move only free pieces in a transfer`.

## Task 4: documentation

Files: `README.md`, `docs/api.md`.

1. No new test (prose only; `test/docs.test.ts` must keep passing).
2. Edit. Copy the text of each block as it is.

`README.md`, "How it works": replace the bullet `Stock goes down when an order ships.` with:

```
- A placed order holds the pieces of its lines until it is cancelled or shipped. Stock goes down when an order ships. An order that cannot be filled from one warehouse's free stock cannot be placed.
```

`docs/api.md`, Products, add after the sentence about `stock`:

```
Each product also has `available`: its stock over all warehouses minus the pieces of all placed orders. It is a whole number and can be negative.
```

Stock: replace `placing reserves nothing.` with `placing reserves the pieces there until the order is cancelled or shipped.` and add these paragraphs:

```
The free stock of a warehouse is its count minus the pieces of the placed orders assigned to it.

A count may be set below the reserved pieces. No new order then takes pieces in that warehouse, the shortfall also lowers `available`, and a shipment still fails when the pieces are not there. The warehouse pages, the stock report and the low-stock mark show the counted stock.
```

Transfers, the first failure bullet becomes:

```
- 409 `not_enough_stock` when `quantity` is more than the free pieces of the source warehouse. The number left in the message is the free pieces, never below 0.
```

Orders table, the third cell of the `place` row becomes:

```
places a draft, sets the delivery date, reserves the pieces and chooses the warehouse: the first warehouse by name, letter case ignored, whose free stock covers every product of the order. Each need must also be within the product's `available`; else 409 `not_enough_stock` and the order stays a draft
```

Orders table, `cancel` row, add to the third cell:

```
; cancelling a placed order frees its pieces
```

Errors table, the `not_enough_stock` row becomes:

```
| `not_enough_stock` | 409 | Placing: a product's need is above what is available, or no one warehouse has enough free stock for the whole order. Shipping: the order's warehouse holds less than the order needs. Transfer: the source warehouse has fewer free pieces than asked. Nothing is saved, shipped or moved. | `POST /api/orders/:id/place`, `POST /api/orders/:id/ship`, `POST /api/transfers` |
```
3. Run `bash scripts/test.sh`. Expected: passes. Run `npm run build`. Expected: passes.
4. Commit: `Describe stock reservation`.

## Criteria map

| Criterion | Task |
|---|---|
| 1, 2 | 1 |
| 3, 4, 5, 6, 7, 8, 10, 11 | 2 (10's negative number also 1) |
| 9 | 3 |
