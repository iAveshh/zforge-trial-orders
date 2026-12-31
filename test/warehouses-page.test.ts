import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppError } from '../src/http/errors.js';
import { warehousesPage } from '../src/warehouses/pages.js';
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
    expect(await getWarehouse(app.db.pool, main)).toEqual({ id: main, name: 'Main', city: 'Millbrook', phone: '', hours: '' });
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

  it('shows the count paragraph once, between the heading and the table, with the number of listed warehouses (AC1, AC4)', async () => {
    const page = (await app.get('/warehouses')).text;
    expect(page.split('class="count"').length - 1).toBe(1);
    const matches = [...page.matchAll(/<p class="count">(\d+) warehouses?<\/p>/g)];
    expect(matches).toHaveLength(1);
    const at = matches[0]!.index!;
    expect(at).toBeGreaterThan(page.indexOf('<h1>Warehouses</h1>'));
    expect(at).toBeLessThan(page.indexOf('<div class="table">'));
    expect(Number(matches[0]![1])).toBe(listedWarehouses(page).length);
  });

  it('says in one sentence between the heading and the table that a click on a name shows the stock (AC1 to AC4)', async () => {
    const sentence = 'Click a name to see the stock of a warehouse.';
    const page = (await app.get('/warehouses')).text;
    expect(page).toContain(sentence);
    expect(page.indexOf('<h1>Warehouses</h1>')).toBeLessThan(page.indexOf(sentence));
    expect(page.indexOf(sentence)).toBeLessThan(page.indexOf('<div class="table">'));
    expect(headerCells(page)).toEqual(['Name', 'City']);
    for (const warehouse of listedWarehouses(page)) {
      expect(page).toContain(`<a href="/warehouses/${warehouse.id}">${warehouse.name}</a>`);
    }
    const main = await mainId(app);
    expect((await app.get('/products')).text).not.toContain(sentence);
    expect((await app.get(`/warehouses/${main}`)).text).not.toContain(sentence);
  });
});

describe('warehouses count with one warehouse', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
  });
  afterAll(() => app.stop());

  it('reads 1 warehouse with exactly one warehouse (AC2)', async () => {
    const page = (await app.get('/warehouses')).text;
    expect(listedWarehouses(page)).toHaveLength(1);
    expect(page).toContain('<p class="count">1 warehouse</p>');
  });
});

describe('warehouses count with no warehouses', () => {
  it('reads 0 warehouses with no warehouses (AC3)', () => {
    expect(warehousesPage([]).text).toContain('<p class="count">0 warehouses</p>');
  });
});

/** The cells of each row of the table body, as text. */
function bodyRows(page: string): string[][] {
  const body = page.slice(page.indexOf('<tbody>'), page.indexOf('</tbody>'));
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) =>
    [...row[1]!.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]!),
  );
}

const NO_MOVABLE = 'No product can be moved from this warehouse';
const NO_OTHER = 'There is no other warehouse to move pieces to.';

describe('warehouse page', () => {
  let app: TestApp;
  let main: number;
  let north: number;
  let empty: number;
  let zero: number;
  let apple: number;
  let bolt: number;

  beforeAll(async () => {
    app = await startApp();
    main = await mainId(app);
    north = (await app.post('/api/warehouses', { name: 'North', city: 'Eastford' })).json.id;
    empty = (await app.post('/api/warehouses', { name: 'Empty', city: 'Town' })).json.id;
    zero = (await app.post('/api/warehouses', { name: 'Zero', city: 'Town' })).json.id;

    apple = await addProduct(app, 'WP-A', 'Apple');
    await setStock(app, apple, main, 4);
    bolt = await addProduct(app, 'WP-B', 'Bolt');
    await setStock(app, bolt, main, 0);
    await setStock(app, bolt, zero, 0);
    // Cable has a row only in North.
    const cable = await addProduct(app, 'WP-C', 'Cable');
    await app.db.pool.query('DELETE FROM product_stock WHERE product_id = $1 AND warehouse_id = $2', [cable, main]);
    await setStock(app, cable, north, 2);
  });
  afterAll(() => app.stop());

  it('answers 200 with the name as title and heading, and the headers Code, Name, Quantity (AC5)', async () => {
    const response = await app.get(`/warehouses/${main}`);
    expect(response.status).toBe(200);
    expect(response.text).toContain('<title>Main - Order desk</title>');
    expect(response.text).toContain('<h1>Main</h1>');
    expect(headerCells(response.text)).toEqual(['Code', 'Name', 'Quantity']);
  });

  it('lists exactly the products with a row in the warehouse, quantity 0 shown as 0 (AC5)', async () => {
    const rows = bodyRows((await app.get(`/warehouses/${main}`)).text);
    expect(rows).toEqual([
      ['WP-A', 'Apple', '4'],
      ['WP-B', 'Bolt', '0'],
    ]);
  });

  it('shows the headers and no body rows for a warehouse with no products (AC5)', async () => {
    const page = (await app.get(`/warehouses/${empty}`)).text;
    expect(headerCells(page)).toEqual(['Code', 'Name', 'Quantity']);
    expect(bodyRows(page)).toEqual([]);
  });

  it('says no product can be moved, and shows no move form, when no product is above 0 (AC7)', async () => {
    for (const id of [empty, zero]) {
      const page = (await app.get(`/warehouses/${id}`)).text;
      expect(page).toContain(NO_MOVABLE);
      expect(page).not.toContain('<select');
      expect(page).not.toContain(`action="/warehouses/${id}/transfers"`);
    }
  });

  it('shows the move form with only the products above 0 and the other warehouses (AC7)', async () => {
    const page = (await app.get(`/warehouses/${main}`)).text;
    expect(page).toContain('<h2>Move pieces</h2>');
    expect(page).toContain(`<form class="fields" method="post" action="/warehouses/${main}/transfers">`);
    expect(page).toContain('<select name="productId" required>');
    expect(page).toContain(`<option value="${apple}">WP-A Apple</option>`);
    expect(page).not.toContain(`<option value="${bolt}">WP-B Bolt</option>`);
    expect(page).toContain('<select name="toWarehouseId" required>');
    expect(page).toContain(`<option value="${north}">North</option>`);
    expect(page).not.toContain(`<option value="${main}">Main</option>`);
    expect(page).toContain('<input name="quantity" type="number" min="1" max="1000000" required />');
    expect(page).not.toContain(NO_MOVABLE);
    expect(page).not.toContain(NO_OTHER);
  });

  it('answers 404 with Warehouse not found for an unknown id, and the router refuses malformed ids (AC6)', async () => {
    const unknown = await app.get('/warehouses/999999');
    expect(unknown.status).toBe(404);
    expect(unknown.text).toContain('Warehouse not found');
    for (const path of ['/warehouses/0', '/warehouses/abc', '/warehouses/01']) {
      expect((await app.get(path)).status).toBe(404);
    }
  });

  it('links to the warehouses from the navigation on the warehouse page (AC10)', async () => {
    expect((await app.get(`/warehouses/${main}`)).text).toMatch(NAV_LINK);
  });

  it('changes no product, warehouse or stock row on the two GET pages (AC11)', async () => {
    const snapshot = async () => ({
      products: (await app.db.pool.query('SELECT * FROM products ORDER BY id')).rows,
      warehouses: (await app.db.pool.query('SELECT * FROM warehouses ORDER BY id')).rows,
      stock: (await app.db.pool.query('SELECT * FROM product_stock ORDER BY product_id, warehouse_id')).rows,
    });
    const before = await snapshot();
    expect((await app.get('/warehouses')).status).toBe(200);
    expect((await app.get(`/warehouses/${main}`)).status).toBe(200);
    expect(await snapshot()).toEqual(before);
  });
});

describe('warehouse page without another warehouse', () => {
  it('says there is no other warehouse when a product is above 0 and no other warehouse exists (AC7)', async () => {
    const app = await startApp();
    try {
      const main = await mainId(app);
      const product = await addProduct(app, 'WO-A', 'Anchor');
      await setStock(app, product, main, 5);
      const page = (await app.get(`/warehouses/${main}`)).text;
      expect(page).toContain(NO_OTHER);
      expect(page).not.toContain('<select');
      expect(page).not.toContain(NO_MOVABLE);
    } finally {
      await app.stop();
    }
  });

  it('gives the first note when nothing is movable and no other warehouse exists (AC7)', async () => {
    const app = await startApp();
    try {
      const main = await mainId(app);
      const page = (await app.get(`/warehouses/${main}`)).text;
      expect(page).toContain(NO_MOVABLE);
      expect(page).not.toContain(NO_OTHER);
      expect(page).not.toContain('<select');
    } finally {
      await app.stop();
    }
  });
});

describe('warehouse page escaping', () => {
  let app: TestApp;
  let warehouse: number;

  beforeAll(async () => {
    app = await startApp();
    warehouse = (await app.post('/api/warehouses', { name: '<i>W</i>', city: 'Town' })).json.id;
    const bold = await addProduct(app, 'WE-X', '<b>Bold</b>');
    await setStock(app, bold, warehouse, 3);
  });
  afterAll(() => app.stop());

  it('shows the warehouse and product names escaped, not as markup (AC12)', async () => {
    const page = (await app.get(`/warehouses/${warehouse}`)).text;
    expect(page).toContain('<h1>&lt;i&gt;W&lt;/i&gt;</h1>');
    expect(page).toContain('&lt;b&gt;Bold&lt;/b&gt;');
    expect(page).not.toContain('<b>Bold</b>');
    expect(page).not.toContain('<i>W</i>');
  });
});

describe('warehouse transfer form', () => {
  let app: TestApp;
  let main: number;
  let north: number;
  let product: number;

  async function count(warehouseId: number): Promise<number> {
    const { rows } = await app.db.pool.query(
      'SELECT quantity FROM product_stock WHERE product_id = $1 AND warehouse_id = $2',
      [product, warehouseId],
    );
    return rows[0]?.quantity ?? 0;
  }

  /** Main holds 30 and North 5, as at the start of each test. */
  async function reset(northQuantity = 5): Promise<void> {
    await setStock(app, product, main, 30);
    await setStock(app, product, north, northQuantity);
  }

  beforeAll(async () => {
    app = await startApp();
    main = await mainId(app);
    north = (await app.post('/api/warehouses', { name: 'North', city: 'Eastford' })).json.id;
    product = await addProduct(app, 'TF-A', 'Transfer');
  });
  afterAll(() => app.stop());

  it('moves the pieces, redirects to the warehouse page and changes both counts (AC8)', async () => {
    await reset();
    const response = await app.form(`/warehouses/${main}/transfers`, {
      productId: String(product),
      toWarehouseId: String(north),
      quantity: '10',
    });
    expect(response.status).toBe(303);
    expect(response.location).toBe(`/warehouses/${main}`);
    expect(await count(main)).toBe(20);
    expect(await count(north)).toBe(15);
  });

  it('ignores a posted fromWarehouseId and still takes from the warehouse of the path (AC9)', async () => {
    await reset();
    const response = await app.form(`/warehouses/${main}/transfers`, {
      productId: String(product),
      fromWarehouseId: String(north),
      toWarehouseId: String(north),
      quantity: '10',
    });
    expect(response.status).toBe(303);
    expect(await count(main)).toBe(20);
    expect(await count(north)).toBe(15);
  });

  it('refuses more than the source holds with 409 and changes nothing (AC9)', async () => {
    await reset();
    const response = await app.form(`/warehouses/${main}/transfers`, {
      productId: String(product),
      toWarehouseId: String(north),
      quantity: '31',
    });
    expect(response.status).toBe(409);
    expect(response.text).toContain('Not enough stock of');
    expect(await count(main)).toBe(30);
    expect(await count(north)).toBe(5);
  });

  it('refuses the same warehouse with 400 and changes nothing (AC9)', async () => {
    await reset();
    const response = await app.form(`/warehouses/${main}/transfers`, {
      productId: String(product),
      toWarehouseId: String(main),
      quantity: '10',
    });
    expect(response.status).toBe(400);
    expect(response.text).toContain('From and to must be different warehouses');
    expect(await count(main)).toBe(30);
    expect(await count(north)).toBe(5);
  });

  it('refuses a destination that would hold more than 1000000 with 400 and changes nothing (AC9)', async () => {
    await reset(999995);
    const response = await app.form(`/warehouses/${main}/transfers`, {
      productId: String(product),
      toWarehouseId: String(north),
      quantity: '10',
    });
    expect(response.status).toBe(400);
    expect(response.text).toContain('Destination warehouse would hold more than 1000000 pieces');
    expect(await count(main)).toBe(30);
    expect(await count(north)).toBe(999995);
  });

  it('answers 404 Warehouse not found for an unknown destination and changes nothing (AC9)', async () => {
    await reset();
    const response = await app.form(`/warehouses/${main}/transfers`, {
      productId: String(product),
      toWarehouseId: '999999',
      quantity: '10',
    });
    expect(response.status).toBe(404);
    expect(response.text).toContain('Warehouse not found');
    expect(await count(main)).toBe(30);
    expect(await count(north)).toBe(5);
  });

  it('refuses a quantity that is not a whole number with 400 and changes nothing (AC9)', async () => {
    await reset();
    const response = await app.form(`/warehouses/${main}/transfers`, {
      productId: String(product),
      toWarehouseId: String(north),
      quantity: 'abc',
    });
    expect(response.status).toBe(400);
    expect(response.text).toContain('quantity must be a whole number');
    expect(await count(main)).toBe(30);
    expect(await count(north)).toBe(5);
  });

  it('answers 404 Warehouse not found for an unknown source in the path and changes nothing (AC7, AC9)', async () => {
    await reset();
    const response = await app.form('/warehouses/999999/transfers', {
      productId: String(product),
      toWarehouseId: String(north),
      quantity: '1',
    });
    expect(response.status).toBe(404);
    expect(response.text).toContain('Warehouse not found');
    expect(await count(main)).toBe(30);
    expect(await count(north)).toBe(5);
  });
});

describe('warehouse page sum of pieces', () => {
  let app: TestApp;
  let main: number;
  let single: number;
  let empty: number;
  let zero: number;
  let big: number;
  let east: number;
  let west: number;
  let apple: number;

  async function addWarehouse(name: string): Promise<number> {
    const response = await app.post('/api/warehouses', { name, city: 'Town' });
    expect(response.status).toBe(201);
    return response.json.id;
  }

  /** Checks that the page says the sum exactly once, between its heading and its table. */
  async function expectSum(warehouseId: number, name: string, text: string): Promise<void> {
    const page = (await app.get(`/warehouses/${warehouseId}`)).text;
    const paragraph = `<p class="count">${text}</p>`;
    expect(page.split('class="count"').length - 1).toBe(1);
    expect(page).toContain(paragraph);
    expect(page).toContain(`<h1>${name}</h1>`);
    expect(page.indexOf(paragraph)).toBeGreaterThan(page.indexOf(`<h1>${name}</h1>`));
    expect(page.indexOf(paragraph)).toBeLessThan(page.indexOf('<div class="table">'));
  }

  beforeAll(async () => {
    app = await startApp();
    main = await mainId(app);
    single = await addWarehouse('Single');
    empty = await addWarehouse('Empty');
    zero = await addWarehouse('Zero');
    big = await addWarehouse('Big');
    east = await addWarehouse('East');
    west = await addWarehouse('West');

    apple = await addProduct(app, 'PS-A', 'Apple');
    const bolt = await addProduct(app, 'PS-B', 'Bolt');
    await setStock(app, apple, main, 4);
    await setStock(app, bolt, main, 8);
    await setStock(app, apple, single, 1);
    await setStock(app, bolt, single, 0);
    await setStock(app, bolt, zero, 0);
    await setStock(app, apple, big, 700);
    await setStock(app, bolt, big, 800);
    await setStock(app, apple, east, 4);
    await setStock(app, bolt, east, 6);
    await setStock(app, apple, west, 2);
  });
  afterAll(() => app.stop());

  it('says the sum of all quantities in the table (AC1)', async () => {
    await expectSum(main, 'Main', '12 pieces');
  });

  it('writes a large sum as plain digits (AC1)', async () => {
    await expectSum(big, 'Big', '1500 pieces');
  });

  it('says 1 piece for a sum of one (AC2)', async () => {
    await expectSum(single, 'Single', '1 piece');
  });

  it('says 0 pieces with no product rows and with only rows of quantity 0 (AC3)', async () => {
    await expectSum(empty, 'Empty', '0 pieces');
    await expectSum(zero, 'Zero', '0 pieces');
  });

  it('shows the new sums of source and destination after a move (AC4)', async () => {
    await expectSum(east, 'East', '10 pieces');
    await expectSum(west, 'West', '2 pieces');
    const response = await app.form(`/warehouses/${east}/transfers`, {
      productId: String(apple),
      toWarehouseId: String(west),
      quantity: '3',
    });
    expect(response.status).toBe(303);
    await expectSum(east, 'East', '7 pieces');
    await expectSum(west, 'West', '5 pieces');
  });
});
