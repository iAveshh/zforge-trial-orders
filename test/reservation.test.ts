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
