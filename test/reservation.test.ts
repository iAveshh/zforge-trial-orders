import { afterEach, describe, expect, it, vi } from 'vitest';
import { listProducts } from '../src/products/store.js';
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

  it('adds up the placed lines once for the whole list, not once per product', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 5 });
    await placed([[product.id, 2]]);
    const query = vi.spyOn(app.db.pool, 'query');
    await listProducts(app.db.pool);
    const sql = String(query.mock.calls[0]![0]);
    query.mockRestore();

    const [{ 'QUERY PLAN': plan }] = (await app.db.pool.query(`EXPLAIN (FORMAT JSON) ${sql}`)).rows;
    expect(tablesReadPerRow(plan[0].Plan)).not.toContain('order_lines');
  });
});

interface PlanNode {
  'Relation Name'?: string;
  'Parent Relationship'?: string;
  Plans?: PlanNode[];
}

/** The tables read inside a subquery that runs once for each row of the query around it. */
function tablesReadPerRow(node: PlanNode, perRow = false): string[] {
  const inside = perRow || node['Parent Relationship'] === 'SubPlan';
  const own = inside && node['Relation Name'] ? [node['Relation Name']] : [];
  return [...own, ...(node.Plans ?? []).flatMap((child) => tablesReadPerRow(child, inside))];
}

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
