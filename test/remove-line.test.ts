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
