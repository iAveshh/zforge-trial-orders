import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, placedOrder, SHIPMENT, stockOf } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

/** A shipped order with the given lines, each `[productId, quantity]`; the answer of the ship call. */
async function shipped(lines: [number, number][]) {
  const order = await newOrder(app);
  for (const [productId, quantity] of lines) {
    await app.post(`/api/orders/${order.id}/lines`, { productId, quantity });
  }
  await app.post(`/api/orders/${order.id}/place`);
  const response = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
  expect(response.status).toBe(200);
  return response.json;
}

async function returnCount(orderId: number): Promise<number> {
  const result = await app.db.pool.query('SELECT count(*)::int AS n FROM returns WHERE order_id = $1', [orderId]);
  return result.rows[0].n;
}

/** Asks for a return that the rules refuse, and checks that nothing was saved and the order page is unchanged. */
async function expectRefused(orderId: number, body: unknown) {
  const before = (await app.get(`/orders/${orderId}`)).text;
  const returnsBefore = await returnCount(orderId);
  const response = await app.post(`/api/orders/${orderId}/returns`, body);
  expect(response.status).toBe(409);
  expect(response.json.error.code).toBe('return_not_allowed');
  expect(await returnCount(orderId)).toBe(returnsBefore);
  expect((await app.get(`/orders/${orderId}`)).text).toBe(before);
}

describe('return route', () => {
  it('answers 404 for an unknown order, 403 for a foreign origin and 400 for an array body', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 1]]);
    const lines = [{ lineId: order.lines[0].id, quantity: 1 }];

    const unknown = await app.post('/api/orders/999999/returns', { condition: 'damaged', lines });
    expect(unknown.status).toBe(404);
    expect(unknown.json.error.code).toBe('not_found');

    const foreign = await fetch(`${app.base}/api/orders/${order.id}/returns`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://elsewhere.example' },
      body: JSON.stringify({ condition: 'damaged', lines }),
    });
    expect(foreign.status).toBe(403);
    expect((await foreign.json()).error.code).toBe('foreign_origin');

    const array = await app.post(`/api/orders/${order.id}/returns`, [{ condition: 'damaged', lines }]);
    expect(array.status).toBe(400);
    expect(array.json.error.code).toBe('invalid_input');
    expect(await returnCount(order.id)).toBe(0);
  });
});

describe('return calls', () => {
  it('records a return of one piece and answers 201 with its refund (AC1, AC2)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;

    const response = await app.post(`/api/orders/${order.id}/returns`, {
      condition: 'damaged',
      lines: [{ lineId, quantity: 1 }],
    });
    expect(response.status).toBe(201);
    expect(response.json).toEqual({
      id: expect.any(Number),
      orderId: order.id,
      condition: 'damaged',
      lines: [{ lineId, quantity: 1 }],
      refundCents: 400, // 333 plus 20% tax of 333, rounded half up
      refundedAt: null,
    });
  });

  it('takes condition only: the old state field is refused with 400, and the answer has no state (AC3)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;

    const old = await app.post(`/api/orders/${order.id}/returns`, { state: 'damaged', lines: [{ lineId, quantity: 1 }] });
    expect(old.status).toBe(400);
    expect(old.json.error.code).toBe('invalid_input');
    expect(await returnCount(order.id)).toBe(0);

    const response = await app.post(`/api/orders/${order.id}/returns`, { condition: 'damaged', lines: [{ lineId, quantity: 1 }] });
    expect(response.status).toBe(201);
    expect(response.json).not.toHaveProperty('state');
    expect(response.json.condition).toBe('damaged');
    const list = (await app.get(`/api/orders/${order.id}/returns`)).json.returns;
    expect(list[0]).not.toHaveProperty('state');
    expect(list[0].condition).toBe('damaged');
  });

  it('refunds the price and tax of two pieces, never the shipping (AC2)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const response = await app.post(`/api/orders/${order.id}/returns`, {
      condition: 'damaged',
      lines: [{ lineId: order.lines[0].id, quantity: 2 }],
    });
    expect(response.status).toBe(201);
    // 2 x 333 = 666 plus 133 tax = 799; the shipping charge of 750 is not part of it.
    expect(response.json.refundCents).toBe(799);
  });

  it('refuses a return of an order that is not shipped, with nothing saved', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await newOrder(app);
    const added = await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    await expectRefused(order.id, { condition: 'damaged', lines: [{ lineId: added.json.lines[0].id, quantity: 1 }] });
  });

  it('refuses a return of a shipped status that has no shipment', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await placedOrder(app, product.id, 1);
    await app.db.pool.query(`UPDATE orders SET status = 'shipped' WHERE id = $1`, [order.id]);
    await expectRefused(order.id, { condition: 'damaged', lines: [{ lineId: order.lines[0].id, quantity: 1 }] });
  });

  it('refuses a line of another order', async () => {
    const product = await newProduct(app, { stock: 10 });
    const mine = await shipped([[product.id, 2]]);
    const theirs = await shipped([[product.id, 2]]);
    await expectRefused(mine.id, { condition: 'damaged', lines: [{ lineId: theirs.lines[0].id, quantity: 1 }] });
  });

  it('refuses more pieces than shipped in a second return, and keeps the first', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;
    expect(
      (await app.post(`/api/orders/${order.id}/returns`, { condition: 'damaged', lines: [{ lineId, quantity: 2 }] })).status,
    ).toBe(201);
    await expectRefused(order.id, { condition: 'damaged', lines: [{ lineId, quantity: 2 }] });
    expect(await returnCount(order.id)).toBe(1);
  });

  it('refuses an empty list of lines', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 1]]);
    await expectRefused(order.id, { condition: 'damaged', lines: [] });
  });

  it('refuses a zero quantity', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 1]]);
    await expectRefused(order.id, { condition: 'damaged', lines: [{ lineId: order.lines[0].id, quantity: 0 }] });
  });

  it('refuses a request made before the order shipped', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 1]]);
    await app.db.pool.query(`UPDATE shipments SET shipped_at = now() + interval '1 day' WHERE order_id = $1`, [order.id]);
    await expectRefused(order.id, { condition: 'damaged', lines: [{ lineId: order.lines[0].id, quantity: 1 }] });
  });

  it('refuses a request more than 30 days after shipping', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 1]]);
    await app.db.pool.query(`UPDATE shipments SET shipped_at = now() - interval '31 days' WHERE order_id = $1`, [
      order.id,
    ]);
    await expectRefused(order.id, { condition: 'damaged', lines: [{ lineId: order.lines[0].id, quantity: 1 }] });
  });

  it('answers 404 for a return of an unknown order (AC5)', async () => {
    const response = await app.post('/api/orders/999999/returns', { condition: 'damaged', lines: [{ lineId: 1, quantity: 1 }] });
    expect(response.status).toBe(404);
    expect(response.json.error.code).toBe('not_found');
  });

  it('keeps the stock of a damaged return as it was (AC7)', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const before = await stockOf(app, product.id);
    const response = await app.post(`/api/orders/${order.id}/returns`, {
      condition: 'damaged',
      lines: [{ lineId: order.lines[0].id, quantity: 1 }],
    });
    expect(response.status).toBe(201);
    expect(await stockOf(app, product.id)).toBe(before);
  });
});

describe('return stock', () => {
  it('puts unopened pieces back into stock, and leaves it alone for damaged ones (AC6, AC7)', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const before = await stockOf(app, product.id);
    expect(before).toBe(7);

    const unopened = await app.post(`/api/orders/${order.id}/returns`, {
      condition: 'unopened',
      lines: [{ lineId: order.lines[0].id, quantity: 2 }],
    });
    expect(unopened.status).toBe(201);
    expect(await stockOf(app, product.id)).toBe(before + 2);

    const other = await shipped([[product.id, 1]]);
    const damaged = await app.post(`/api/orders/${other.id}/returns`, {
      condition: 'damaged',
      lines: [{ lineId: other.lines[0].id, quantity: 1 }],
    });
    expect(damaged.status).toBe(201);
    expect(await stockOf(app, product.id)).toBe(before + 2 - 1);
  });

  it('puts unopened pieces of an order placed from Main back into Main, and leaves another warehouse as it was', async () => {
    const product = await newProduct(app, { stock: 10 });
    const north = (await app.post('/api/warehouses', { name: 'North', city: 'Eastford' })).json;
    expect((await app.post(`/api/products/${product.id}/stock`, { warehouseId: north.id, quantity: 4 })).status).toBe(200);
    const order = await shipped([[product.id, 3]]);

    const unopened = await app.post(`/api/orders/${order.id}/returns`, {
      condition: 'unopened',
      lines: [{ lineId: order.lines[0].id, quantity: 2 }],
    });
    expect(unopened.status).toBe(201);
    const rows = (
      await app.db.pool.query(
        `SELECT w.name, ps.quantity FROM product_stock ps JOIN warehouses w ON w.id = ps.warehouse_id
         WHERE ps.product_id = $1`,
        [product.id],
      )
    ).rows;
    expect(Object.fromEntries(rows.map((row: { name: string; quantity: number }) => [row.name, row.quantity]))).toEqual({
      Main: 9,
      North: 4,
    });
  });

  it('puts back each product of an unopened return by its pieces', async () => {
    const first = await newProduct(app, { stock: 10 });
    const second = await newProduct(app, { stock: 10 });
    const order = await shipped([
      [first.id, 2],
      [second.id, 3],
    ]);
    const [firstBefore, secondBefore] = [await stockOf(app, first.id), await stockOf(app, second.id)];
    const response = await app.post(`/api/orders/${order.id}/returns`, {
      condition: 'unopened',
      lines: [
        { lineId: order.lines[0].id, quantity: 1 },
        { lineId: order.lines[1].id, quantity: 2 },
      ],
    });
    expect(response.status).toBe(201);
    expect(await stockOf(app, first.id)).toBe(firstBefore + 1);
    expect(await stockOf(app, second.id)).toBe(secondBefore + 2);
  });

  it('lets only one of two simultaneous returns take the last pieces, and stocks it once (AC8)', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 2]]);
    const before = await stockOf(app, product.id);
    const lineId = order.lines[0].id;
    const responses = await Promise.all(
      [1, 2].map(() =>
        app.post(`/api/orders/${order.id}/returns`, { condition: 'unopened', lines: [{ lineId, quantity: 2 }] }),
      ),
    );
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(responses.find((response) => response.status === 409)!.json.error.code).toBe('return_not_allowed');
    const returned = await app.db.pool.query(
      'SELECT coalesce(sum(rl.quantity), 0)::int AS n FROM return_lines rl JOIN returns r ON r.id = rl.return_id WHERE r.order_id = $1',
      [order.id],
    );
    expect(returned.rows[0].n).toBe(2);
    expect(await stockOf(app, product.id)).toBe(before + 2);
  });
});

describe('return stock of an order from another warehouse', () => {
  let own: TestApp | undefined;
  afterEach(async () => {
    await own?.stop();
    own = undefined;
  });

  it('puts unopened pieces back into the warehouse the order shipped from, and leaves Main as it was', async () => {
    own = await startApp();
    const east = (await own.post('/api/warehouses', { name: 'East', city: 'Harwick' })).json;
    const product = await newProduct(own, { stock: 10 });
    await own.post(`/api/products/${product.id}/stock`, { warehouseId: east.id, quantity: 10 });
    const order = await newOrder(own);
    const line = (await own.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 3 })).json.lines[0];
    expect((await own.post(`/api/orders/${order.id}/place`)).json).toMatchObject({ warehouseName: 'East' });
    expect((await own.post(`/api/orders/${order.id}/ship`, SHIPMENT)).status).toBe(200);

    const returned = await own.post(`/api/orders/${order.id}/returns`, {
      condition: 'unopened',
      lines: [{ lineId: line.id, quantity: 2 }],
    });
    expect(returned.status).toBe(201);
    const rows = (
      await own.db.pool.query(
        `SELECT w.name, ps.quantity FROM product_stock ps JOIN warehouses w ON w.id = ps.warehouse_id
         WHERE ps.product_id = $1`,
        [product.id],
      )
    ).rows;
    // East held 10, shipped 3, and takes back 2; Main was never touched.
    expect(Object.fromEntries(rows.map((row: { name: string; quantity: number }) => [row.name, row.quantity]))).toEqual({
      Main: 10,
      East: 9,
    });
  });
});

describe('return list', () => {
  it('answers 404 for an unknown order and an empty list for an order with no returns', async () => {
    const unknown = await app.get('/api/orders/999999/returns');
    expect(unknown.status).toBe(404);
    expect(unknown.json.error.code).toBe('not_found');

    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 1]]);
    expect(await app.get(`/api/orders/${order.id}/returns`)).toMatchObject({ status: 200, json: { returns: [] } });
  });

  it('lists the returns oldest first, with the refunds the POST answers gave', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;
    const posted = [];
    for (const quantity of [1, 2]) {
      const response = await app.post(`/api/orders/${order.id}/returns`, {
        condition: 'damaged',
        lines: [{ lineId, quantity }],
      });
      expect(response.status).toBe(201);
      posted.push(response.json);
    }

    const list = await app.get(`/api/orders/${order.id}/returns`);
    expect(list.status).toBe(200);
    expect(list.json.returns).toEqual(posted);
    // The second return is priced after the first piece came back: 1199 - 400 = 799.
    expect(list.json.returns.map((item: { refundCents: number }) => item.refundCents)).toEqual([400, 799]);
  });

  it('lists refundedAt as null for each return', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 2]]);
    const lineId = order.lines[0].id;
    for (const quantity of [1, 1]) {
      expect(
        (await app.post(`/api/orders/${order.id}/returns`, { condition: 'damaged', lines: [{ lineId, quantity }] })).status,
      ).toBe(201);
    }
    const list = (await app.get(`/api/orders/${order.id}/returns`)).json.returns;
    expect(list).toHaveLength(2);
    expect(list.map((item: { refundedAt: unknown }) => item.refundedAt)).toEqual([null, null]);
  });

  it('keeps each refund when a later return has the earlier created_at (AC9)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;
    const posted = [];
    for (const quantity of [1, 2]) {
      posted.push((await app.post(`/api/orders/${order.id}/returns`, { condition: 'damaged', lines: [{ lineId, quantity }] })).json);
    }
    // The return with the higher id gets the earlier created_at, so a list by created_at would swap them.
    await app.db.pool.query(
      `UPDATE returns SET created_at = now() - interval '1 day' WHERE id = (SELECT max(id) FROM returns WHERE order_id = $1)`,
      [order.id],
    );

    const list = (await app.get(`/api/orders/${order.id}/returns`)).json.returns;
    expect(list.map((item: { id: number }) => item.id)).toEqual(posted.map((item) => item.id));
    expect(list.map((item: { refundCents: number }) => item.refundCents)).toEqual([400, 799]);
    expect(list).toEqual(posted);
  });
});
