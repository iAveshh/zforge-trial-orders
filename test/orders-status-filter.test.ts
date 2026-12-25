import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { send, setupWorld, stopWorld, type World } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

function orderHrefs(html: string): string[] {
  return [...html.matchAll(/href="(\/orders\/\d+)"/g)].map((match) => match[1]!);
}

describe('the order list filtered by status (admin)', () => {
  let app: TestApp;
  let product: { id: number };
  let draft: number;
  let placed: number;
  let shipped: number;
  let cancelled: number;

  beforeAll(async () => {
    app = await startApp();
    product = await newProduct(app, { stock: 100 });
    draft = (await newOrder(app)).id;
    placed = (await placedOrder(app, product.id)).id;
    shipped = (await placedOrder(app, product.id)).id;
    await app.post(`/api/orders/${shipped}/ship`, SHIPMENT);
    cancelled = (await newOrder(app)).id;
    await app.post(`/api/orders/${cancelled}/cancel`);
  });
  afterAll(() => app.stop());

  const seeded = () => ({ draft, placed, shipped, cancelled });

  it.each(['placed', 'draft', 'shipped', 'cancelled'] as const)(
    'shows only the %s orders (criterion 1)',
    async (status) => {
      const response = await app.get(`/orders?status=${status}`);
      expect(response.status).toBe(200);
      for (const [name, id] of Object.entries(seeded())) {
        const link = `href="/orders/${id}"`;
        if (name === status) expect(response.text, `${name} is listed`).toContain(link);
        else expect(response.text, `${name} is not listed`).not.toContain(link);
      }
    },
  );

  it('lists all four orders with no status (criterion 3)', async () => {
    const response = await app.get('/orders');
    for (const id of Object.values(seeded())) {
      expect(response.text).toContain(`href="/orders/${id}"`);
    }
  });

  it('lists all four orders for an unknown status or a repeated status (criterion 4)', async () => {
    for (const path of ['/orders?status=unknown', '/orders?status=placed&status=draft']) {
      const response = await app.get(path);
      for (const id of Object.values(seeded())) {
        expect(response.text, `${path} lists ${id}`).toContain(`href="/orders/${id}"`);
      }
    }
  });

  it('combines the status with the sort, and keeps the status in the sort links (criterion 5)', async () => {
    const high = (await placedOrder(app, product.id, 3)).id;
    const low = (await placedOrder(app, product.id, 1)).id;
    const response = await app.get('/orders?status=placed&sort=total');
    expect(response.status).toBe(200);
    expect(orderHrefs(response.text)).toEqual([`/orders/${high}`, `/orders/${low}`, `/orders/${placed}`]);
    expect(response.text).toContain('href="/orders?sort=customer&amp;status=placed"');
  });
});

describe('the order list filtered by status (customer)', () => {
  let world: World;

  beforeAll(async () => {
    world = await setupWorld();
  });
  afterAll(() => stopWorld(world));

  it('shows a customer only its own orders with that status, and no New order (criterion 6)', async () => {
    const { app, a, b } = world;
    const response = await send(app, 'GET', '/orders?status=placed', a.token);
    expect(response.status).toBe(200);
    const listed = orderHrefs(response.text);
    expect(listed).toContain(`/orders/${a.placed}`);
    for (const other of [a.draft, a.shipped, b.placed, b.draft, b.shipped]) {
      expect(listed).not.toContain(`/orders/${other}`);
    }
    expect(response.text).not.toContain('New order');
  });
});

// Characterisation: the order API never reads the status filter. These tests pass against the unchanged API and
// catch a regression made in the list route.
describe('the order API ignores the status filter (criterion 7)', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
    const product = await newProduct(app, { stock: 100 });
    await newOrder(app);
    await placedOrder(app, product.id);
  });
  afterAll(() => app.stop());

  it('GET /api/orders returns every order, with and without status=placed, the same body', async () => {
    const all = await app.get('/api/orders');
    const filtered = await app.get('/api/orders?status=placed');
    expect(all.status).toBe(200);
    expect(filtered.status).toBe(200);
    expect(all.json.orders).toHaveLength(2);
    expect(filtered.text).toBe(all.text);
  });

  it('GET /api/orders.csv returns every order, with and without status=placed, the same body', async () => {
    const all = await app.get('/api/orders.csv');
    const filtered = await app.get('/api/orders.csv?status=placed');
    expect(all.status).toBe(200);
    expect(filtered.status).toBe(200);
    expect(filtered.text).toBe(all.text);
  });
});
