import { afterEach, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, SHIPMENT, stockIn } from './helpers/orders.js';

describe('order page: the warehouse of the order', () => {
  let app: TestApp | undefined;
  afterEach(async () => {
    await app?.stop();
    app = undefined;
  });

  it('shows the warehouse a placed order ships from, and that none is chosen for a draft', async () => {
    app = await startApp();
    await app.post('/api/warehouses', { name: 'East', city: 'Harwick' });
    const product = await newProduct(app, { stock: 10 });
    await stockIn(app.db.pool, product.id, 'East', 10);

    const draft = await newOrder(app);
    await app.post(`/api/orders/${draft.id}/lines`, { productId: product.id, quantity: 1 });
    const placed = await newOrder(app);
    await app.post(`/api/orders/${placed.id}/lines`, { productId: product.id, quantity: 2 });
    await app.post(`/api/orders/${placed.id}/place`);

    const draftPage = (await app.get(`/orders/${draft.id}`)).text;
    expect(draftPage).toMatch(
      /<dt>Warehouse<\/dt>\s*<dd>No warehouse chosen until the order is placed<\/dd>/,
    );
    const placedPage = (await app.get(`/orders/${placed.id}`)).text;
    expect(placedPage).toMatch(/<dt>Warehouse<\/dt>\s*<dd>East<\/dd>/);
    expect(placedPage).not.toContain('No warehouse chosen');
  });

  it('has no warehouse selector or input on a draft or a placed order', async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 10 });
    const draft = await newOrder(app);
    const placed = await newOrder(app);
    await app.post(`/api/orders/${placed.id}/lines`, { productId: product.id, quantity: 1 });
    await app.post(`/api/orders/${placed.id}/place`);
    await app.post(`/api/orders/${placed.id}/ship`, SHIPMENT);

    for (const id of [draft.id, placed.id]) {
      const page = (await app.get(`/orders/${id}`)).text;
      expect(page).not.toMatch(/<(select|input)[^>]*warehouse/i);
    }
  });
});
