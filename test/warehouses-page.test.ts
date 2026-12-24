import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../src/http/errors.js';
import { getWarehouse, listWarehouseProducts } from '../src/warehouses/store.js';
import { startApp, type TestApp } from './helpers/app.js';

function product(code: string, name: string) {
  return { code, name, priceCents: 100, taxRate: 0, stock: 0, reorderLevel: 0, weightGrams: 0 };
}

async function mainId(app: TestApp): Promise<number> {
  const { warehouses } = (await app.get('/api/warehouses')).json;
  return warehouses.find((w: { name: string }) => w.name === 'Main').id;
}

async function addProduct(app: TestApp, code: string, name: string): Promise<number> {
  const response = await app.post('/api/products', product(code, name));
  expect(response.status).toBe(201);
  return response.json.id;
}

async function setStock(app: TestApp, productId: number, warehouseId: number, quantity: number): Promise<void> {
  expect((await app.post(`/api/products/${productId}/stock`, { warehouseId, quantity })).status).toBe(200);
}

describe('warehouse store reads', () => {
  let app: TestApp;
  let main: number;
  let north: number;

  beforeAll(async () => {
    app = await startApp();
    main = await mainId(app);
    north = (await app.post('/api/warehouses', { name: 'North', city: 'Eastford' })).json.id;

    // Bolt has a row in Main with quantity 0.
    const bolt = await addProduct(app, 'WR-B', 'Bolt');
    await setStock(app, bolt, main, 0);
    // Cable has a row only in North.
    const cable = await addProduct(app, 'WR-C', 'Cable');
    await app.db.pool.query('DELETE FROM product_stock WHERE product_id = $1 AND warehouse_id = $2', [cable, main]);
    await setStock(app, cable, north, 5);
    // Apple has a row in Main with quantity 3.
    const apple = await addProduct(app, 'WR-A', 'Apple');
    await setStock(app, apple, main, 3);
  });
  afterAll(() => app.stop());

  it('reads one warehouse by id', async () => {
    expect(await getWarehouse(app.db.pool, main)).toEqual({ id: main, name: 'Main', city: 'Millbrook' });
  });

  it('refuses an unknown warehouse with 404 not_found', async () => {
    const error = await getWarehouse(app.db.pool, 999999).then(
      () => undefined,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).status).toBe(404);
    expect((error as AppError).code).toBe('not_found');
    expect((error as AppError).message).toBe('Warehouse not found');
  });

  it('lists the products of one warehouse ordered by code, including quantity 0 and no other warehouse', async () => {
    expect(await listWarehouseProducts(app.db.pool, main)).toEqual([
      { id: expect.any(Number), code: 'WR-A', name: 'Apple', quantity: 3 },
      { id: expect.any(Number), code: 'WR-B', name: 'Bolt', quantity: 0 },
    ]);
  });
});

/** The text of each cell of the table's header row. */
function headerCells(page: string): string[] {
  const head = page.slice(page.indexOf('<thead>'), page.indexOf('</thead>'));
  return [...head.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]!);
}

/** The names of the warehouses listed in the table body, in order, with their ids. */
function listedWarehouses(page: string): { id: number; name: string }[] {
  const body = page.slice(page.indexOf('<tbody>'), page.indexOf('</tbody>'));
  return [...body.matchAll(/<a href="\/warehouses\/(\d+)">([^<]*)<\/a>/g)].map((m) => ({
    id: Number(m[1]),
    name: m[2]!,
  }));
}

const NAV_LINK = /<a href="\/products">Products<\/a>\s*<a href="\/warehouses">Warehouses<\/a>\s*<a href="\/reports\/stock">Stock report<\/a>/;

describe('warehouses overview', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
  });
  afterAll(() => app.stop());

  async function warehouseCount(): Promise<number> {
    return (await app.db.pool.query('SELECT count(*)::int AS n FROM warehouses')).rows[0].n;
  }

  it('answers 200 with the title, the headers and the warehouses in id order, Main first (AC1)', async () => {
    const response = await app.get('/warehouses');
    expect(response.status).toBe(200);
    expect(response.text).toContain('<h1>Warehouses</h1>');
    expect(headerCells(response.text)).toEqual(['Name', 'City']);
    expect(listedWarehouses(response.text)[0]).toEqual({ id: expect.any(Number), name: 'Main' });
    const ids = listedWarehouses(response.text).map((w) => w.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
  });

  it('adds a warehouse from the form, redirects to the list and lists it (AC2)', async () => {
    const before = await warehouseCount();
    const response = await app.form('/warehouses', { name: 'North', city: 'Eastford' });
    expect(response.status).toBe(303);
    expect(response.location).toBe('/warehouses');
    expect(await warehouseCount()).toBe(before + 1);
    const page = (await app.get('/warehouses')).text;
    expect(listedWarehouses(page).map((w) => w.name)).toContain('North');
  });

  it('refuses a name that exists in another letter case with 409 and adds no row (AC3)', async () => {
    const before = await warehouseCount();
    const response = await app.form('/warehouses', { name: 'main', city: 'Town' });
    expect(response.status).toBe(409);
    expect(response.text).toContain('A warehouse with this name already exists');
    expect(await warehouseCount()).toBe(before);
  });

  it('refuses a blank name or city with 400 and adds no row (AC4)', async () => {
    const before = await warehouseCount();
    const noName = await app.form('/warehouses', { name: '   ', city: 'Town' });
    expect(noName.status).toBe(400);
    expect(noName.text).toContain('Name is required');
    const noCity = await app.form('/warehouses', { name: 'Dock', city: ' ' });
    expect(noCity.status).toBe(400);
    expect(noCity.text).toContain('City is required');
    expect(await warehouseCount()).toBe(before);
  });

  it('shows a name with markup escaped, not as markup (AC12)', async () => {
    expect((await app.form('/warehouses', { name: '<i>W</i>', city: 'Town' })).status).toBe(303);
    const page = (await app.get('/warehouses')).text;
    expect(page).toContain('&lt;i&gt;W&lt;/i&gt;');
    expect(page).not.toContain('<i>W</i>');
  });

  it('has the add form posting to /warehouses with name and city fields (AC2)', async () => {
    const page = (await app.get('/warehouses')).text;
    expect(page).toContain('<form class="fields" method="post" action="/warehouses">');
    expect(page).toContain('<input name="name" required maxlength="100" />');
    expect(page).toContain('<input name="city" required maxlength="100" />');
  });

  it('links to the warehouses from the navigation after the Products link on every page (AC10)', async () => {
    for (const path of ['/warehouses', '/products', '/reports/stock', '/no-such-page']) {
      expect((await app.get(path)).text).toMatch(NAV_LINK);
    }
  });
});
