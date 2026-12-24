import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, SHIPMENT } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(async () => {
  await app.stop();
});

/** An order with the given lines, each `[productId, quantity]`, not yet placed. */
async function draftOrder(lines: [number, number][]) {
  const order = await newOrder(app);
  for (const [productId, quantity] of lines) {
    await app.post(`/api/orders/${order.id}/lines`, { productId, quantity });
  }
  return order;
}

/** A shipped order with the given lines; the answer of the ship call. */
async function shipped(lines: [number, number][]) {
  const order = await draftOrder(lines);
  await app.post(`/api/orders/${order.id}/place`);
  const response = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
  expect(response.status).toBe(200);
  return response.json;
}

describe('order page returns section', () => {
  it('shows the return form and the empty list on a shipped order (AC1, AC2)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;

    const page = await app.get(`/orders/${order.id}`);
    expect(page.status).toBe(200);
    expect(page.text).toContain('<h2>Returns</h2>');
    expect(page.text).toContain('No returns');
    expect(page.text).toContain(`action="/orders/${order.id}/returns"`);
    expect(page.text).toContain('<select name="state">');
    expect(page.text).toContain(`name="line_${lineId}"`);
  });

  it('shows no returns section on a placed or draft order (AC6)', async () => {
    const product = await newProduct(app, { stock: 10 });
    const draft = await draftOrder([[product.id, 1]]);
    const placed = await draftOrder([[product.id, 1]]);
    await app.post(`/api/orders/${placed.id}/place`);

    for (const order of [draft, placed]) {
      const page = await app.get(`/orders/${order.id}`);
      expect(page.status).toBe(200);
      expect(page.text).not.toContain('<h2>Returns</h2>');
      expect(page.text).not.toContain(`action="/orders/${order.id}/returns"`);
    }
  });
});
