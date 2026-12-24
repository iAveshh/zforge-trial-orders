import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listReturnRows, listReturns } from '../src/returns/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, SHIPMENT } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(async () => {
  await app.stop();
});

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

async function recordReturn(orderId: number, lineId: number, quantity: number) {
  const response = await app.post(`/api/orders/${orderId}/returns`, {
    condition: 'damaged',
    lines: [{ lineId, quantity }],
  });
  expect(response.status).toBe(201);
  return response.json;
}

describe('listReturnRows', () => {
  it('gives the same refund and refund time as listReturns, with createdAt as a Date', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;
    await recordReturn(order.id, lineId, 1);
    await recordReturn(order.id, lineId, 2);

    const rows = await listReturnRows(app.db.pool, order.id);
    const answers = await listReturns(app.db.pool, order.id);
    expect(rows.map((row) => row.id)).toEqual(answers.map((answer) => answer.id));
    expect(rows.map((row) => row.refundCents)).toEqual(answers.map((answer) => answer.refundCents));
    expect(rows.map((row) => row.refundedAt)).toEqual(answers.map((answer) => answer.refundedAt));
    expect(rows.map((row) => row.refundCents)).toEqual([400, 799]);
    expect(rows[0]!.createdAt).toBeInstanceOf(Date);
    expect(rows[0]!.lines).toEqual([{ lineId, quantity: 1 }]);
  });

  it('answers not_found for an unknown order, as listReturns does', async () => {
    await expect(listReturnRows(app.db.pool, 999999)).rejects.toMatchObject({ code: 'not_found' });
  });
});
