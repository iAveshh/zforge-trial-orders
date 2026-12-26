import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deliveryDate } from '../src/orders/delivery.js';
import { readNewOrder } from '../src/orders/input.js';
import { createOrder, getOrder, listLinesOf, listOrders } from '../src/orders/store.js';
import { formatCents } from '../src/shared/text.js';
import { send } from './helpers/access.js';
import { adminSession, startApp, type TestApp } from './helpers/app.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { mainStockOf, newOrder, newProduct, placedOrder, SHIPMENT, stockOf, warehouseIdNamed } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

/** The order page must not show the probe product as a line: a refused quantity saves nothing. */
const expectNoProbeLine = async (orderId: number) =>
  expect((await app.get(`/orders/${orderId}`)).text).not.toContain('<td class="name">Quantity probe</td>');

describe('reading a new order', () => {
  const fields = (deliveryNote: unknown) => ({ customerId: 1, note: '', deliveryNote });

  it('accepts a delivery note of 200 characters and refuses one of 201', () => {
    expect(readNewOrder(fields('x'.repeat(200))).deliveryNote).toBe('x'.repeat(200));
    expect(() => readNewOrder(fields('x'.repeat(201)))).toThrow('Delivery note is too long (at most 200 characters)');
  });

  it('does not count padding spaces, and saves the trimmed text', () => {
    expect(readNewOrder(fields(`  ${'x'.repeat(200)}  `)).deliveryNote).toBe('x'.repeat(200));
    expect(readNewOrder(fields('  ring at the back door  ')).deliveryNote).toBe('ring at the back door');
  });

  it('reads an empty or missing delivery note as null', () => {
    expect(readNewOrder(fields('')).deliveryNote).toBeNull();
    expect(readNewOrder(fields('   ')).deliveryNote).toBeNull();
    expect(readNewOrder({ customerId: 1 }).deliveryNote).toBeNull();
  });

  it('refuses a delivery note that is not text', () => {
    expect(() => readNewOrder(fields(42))).toThrow('Delivery note must be text');
  });
});

describe('orders', () => {
  it('starts as a draft and lists the newest first', async () => {
    const first = await newOrder(app, 'first');
    const second = await newOrder(app, 'second');
    expect(first).toMatchObject({ status: 'draft', note: 'first', deliveryDate: null, lines: [], shipment: null });
    const list = (await app.get('/api/orders')).json.orders;
    expect(list.slice(0, 2).map((order: { id: number }) => order.id)).toEqual([second.id, first.id]);
  });

  it('copies price and tax rate from the product to the line', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 700 });
    const order = await newOrder(app);
    const response = await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 4 });
    expect(response.status).toBe(201);
    expect(response.json.lines).toEqual([
      expect.objectContaining({ productId: product.id, quantity: 4, unitPriceCents: 333, taxRate: 700 }),
    ]);
  });

  it('gives a new line the list price of the order customer when the product is on the list', async () => {
    const product = await newProduct(app, { priceCents: 500 });
    const list = (await app.post('/api/price-lists', { name: 'API line prices' })).json;
    await app.post(`/api/price-lists/${list.id}/prices`, { productId: product.id, priceCents: 420 });
    const order = await newOrder(app);
    await app.post(`/api/customers/${order.customerId}/price-list`, { priceListId: list.id });
    const response = await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    expect(response.status).toBe(201);
    expect(response.json.lines).toEqual([expect.objectContaining({ productId: product.id, unitPriceCents: 420 })]);
  });

  it('sets the delivery date when the order is placed', async () => {
    const product = await newProduct(app);
    const order = await placedOrder(app, product.id);
    expect(order.status).toBe('placed');
    expect(order.deliveryDate).toBe(deliveryDate(new Date(order.placedAt)));
  });

  it('shows the warehouse of an order, null until one is set, in the placed and list answers', async () => {
    const product = await newProduct(app);
    const draft = await newOrder(app);
    expect(draft).toMatchObject({ warehouseId: null, warehouseName: null });
    const cancelled = (await app.post(`/api/orders/${(await newOrder(app)).id}/cancel`)).json;
    expect(cancelled).toMatchObject({ status: 'cancelled', warehouseId: null, warehouseName: null });

    const placed = await placedOrder(app, product.id);
    await app.db.pool.query(
      `UPDATE orders SET warehouse_id = (SELECT id FROM warehouses WHERE name = 'Main') WHERE id = $1`,
      [placed.id],
    );
    const listed = (await app.get('/api/orders')).json.orders;
    const row = listed.find((order: { id: number }) => order.id === placed.id);
    expect(row).toMatchObject({ warehouseName: 'Main' });
    expect(row.warehouseId).toEqual(expect.any(Number));
    expect(listed.find((order: { id: number }) => order.id === draft.id)).toMatchObject({
      warehouseId: null,
      warehouseName: null,
    });
  });

  it('refuses to place an order without lines', async () => {
    const order = await newOrder(app);
    const response = await app.post(`/api/orders/${order.id}/place`);
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('no_lines');
  });

  it('changes lines only in a draft', async () => {
    const product = await newProduct(app);
    const order = await placedOrder(app, product.id);
    const response = await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    expect(response.status).toBe(409);
  });

  it('takes the stock when the order ships', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await newOrder(app);
    for (const quantity of [3, 4]) {
      await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity });
    }
    await app.post(`/api/orders/${order.id}/place`);
    const response = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect(response.status).toBe(200);
    expect(response.json).toMatchObject({ status: 'shipped', shipment: SHIPMENT });
    expect(await mainStockOf(app, product.id)).toBe(3);
  });

  it('ships nothing when one product is short', async () => {
    const plenty = await newProduct(app, { stock: 10 });
    const short = await newProduct(app, { stock: 2 });
    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: plenty.id, quantity: 2 });
    await app.post(`/api/orders/${order.id}/lines`, { productId: short.id, quantity: 2 });
    await app.post(`/api/orders/${order.id}/place`);
    const main = await warehouseIdNamed(app.db.pool, 'Main');
    await app.post(`/api/products/${short.id}/stock`, { warehouseId: main, quantity: 1 });
    const response = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('not_enough_stock');
    expect(await stockOf(app, plenty.id)).toBe(10);
    expect(await stockOf(app, short.id)).toBe(1);
  });

  it('ships only one of two orders for the last item at the same moment', async () => {
    for (let round = 0; round < 5; round += 1) {
      const product = await newProduct(app, { stock: 2 });
      const orders = [await placedOrder(app, product.id), await placedOrder(app, product.id)];
      const main = await warehouseIdNamed(app.db.pool, 'Main');
      await app.post(`/api/products/${product.id}/stock`, { warehouseId: main, quantity: 1 });
      const responses = await Promise.all(orders.map((order) => app.post(`/api/orders/${order.id}/ship`, SHIPMENT)));
      expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
      expect(await stockOf(app, product.id)).toBe(0);
    }
  });

  it('ships one order only once', async () => {
    const product = await newProduct(app, { stock: 5 });
    const order = await placedOrder(app, product.id);
    const responses = await Promise.all([1, 2].map(() => app.post(`/api/orders/${order.id}/ship`, SHIPMENT)));
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await stockOf(app, product.id)).toBe(4);
  });

  it('cancels a draft or a placed order, and nothing moves afterwards', async () => {
    const product = await newProduct(app);
    for (const order of [await newOrder(app), await placedOrder(app, product.id)]) {
      const cancelled = await send(app, 'POST', `/api/orders/${order.id}/cancel`, await adminSession(app));
      expect(cancelled.json.status).toBe('cancelled');
      for (const move of ['cancel', 'place', 'ship']) {
        expect((await app.post(`/api/orders/${order.id}/${move}`, SHIPMENT)).status).toBe(409);
      }
    }
  });

  it.each([
    ['a fraction', 1.5],
    ['text', '2'],
    ['far too large', 100_001],
    ['missing', undefined],
    ['zero', 0],
    ['minus five', -5],
  ])('refuses a quantity that is %s', async (_name, quantity) => {
    const product = await newProduct(app, { name: 'Quantity probe' });
    const order = await newOrder(app);
    const response = await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
    await expectNoProbeLine(order.id);
  });

  it('adds a line with quantity 1 through the API', async () => {
    const product = await newProduct(app);
    const order = await newOrder(app);
    const response = await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    expect(response.status).toBe(201);
    expect(response.json.lines).toEqual([expect.objectContaining({ productId: product.id, quantity: 1 })]);
  });

  it('ignores a warehouse sent with a line: the line takes no warehouse', async () => {
    const product = await newProduct(app);
    const order = await newOrder(app);
    const response = await app.post(`/api/orders/${order.id}/lines`, {
      productId: product.id,
      quantity: 1,
      warehouseId: 999999,
    });
    expect(response.status).toBe(201);
    expect(response.json.warehouseId).toBeNull();
    expect(response.json.lines).toEqual([expect.objectContaining({ productId: product.id, quantity: 1 })]);
    for (const line of response.json.lines) expect(line).not.toHaveProperty('warehouseId');
  });

  it('answers 404 for an unknown order, customer or product', async () => {
    const order = await newOrder(app);
    const product = await newProduct(app);
    const calls = [
      app.post('/api/orders', { customerId: 999999 }),
      app.post(`/api/orders/${order.id}/lines`, { productId: 999999, quantity: 1 }),
      app.post('/api/orders/999999/lines', { productId: product.id, quantity: 1 }),
      app.post('/api/orders/999999/place'),
      app.post('/api/orders/abc/cancel'),
      app.post('/api/orders/0/ship', SHIPMENT),
      app.post('/api/orders/99999999999/place'),
      app.get('/orders/999999'),
      app.get('/orders/abc'),
    ];
    for (const response of await Promise.all(calls)) expect(response.status).toBe(404);
  });

  it('loads the lines of many orders at once, leaving out an order with no lines', async () => {
    const cheap = await newProduct(app, { priceCents: 100, taxRate: 1000 });
    const dear = await newProduct(app, { priceCents: 250, taxRate: 2000 });
    const withLines = await newOrder(app);
    await app.post(`/api/orders/${withLines.id}/lines`, { productId: cheap.id, quantity: 2 });
    await app.post(`/api/orders/${withLines.id}/lines`, { productId: dear.id, quantity: 3 });
    const noLines = await newOrder(app);

    const lines = await listLinesOf(app.db.pool, [withLines.id, noLines.id]);
    expect([...lines.keys()]).toEqual([withLines.id]);
    expect(lines.get(withLines.id)).toEqual([
      { quantity: 2, unitPriceCents: 100, taxRate: 1000, weightGrams: 300 },
      { quantity: 3, unitPriceCents: 250, taxRate: 2000, weightGrams: 300 },
    ]);
    expect((await listLinesOf(app.db.pool, [])).size).toBe(0);
  });
});

describe('order source', () => {
  const customerId = async () => (await app.post('/api/customers', CUSTOMER)).json.id as number;
  const orderCount = async () => (await app.get('/api/orders')).json.orders.length as number;

  it('is phone when the API call leaves it out or sends null', async () => {
    const id = await customerId();
    const omitted = await app.post('/api/orders', { customerId: id, note: '' });
    const nulled = await app.post('/api/orders', { customerId: id, note: '', source: null });
    expect(omitted.status).toBe(201);
    expect(omitted.json.source).toBe('phone');
    expect(nulled.status).toBe(201);
    expect(nulled.json.source).toBe('phone');
  });

  it.each(['phone', 'email', 'web'])('keeps the source %s that the API call names', async (source) => {
    const response = await app.post('/api/orders', { customerId: await customerId(), note: '', source });
    expect(response.status).toBe(201);
    expect(response.json.source).toBe(source);
  });

  it.each([
    ['an empty text', ''],
    ['a capitalised name', 'Phone'],
    ['a name that is not offered', 'fax'],
    ['a number', 1],
    ['a boolean', true],
  ])('refuses %s as a source, with 400 and no order', async (_name, source) => {
    const id = await customerId();
    const before = await orderCount();
    const response = await app.post('/api/orders', { customerId: id, note: '', source });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
    expect(await orderCount()).toBe(before);
  });

  it('carries the source on the answer of the add-line call and in the list', async () => {
    const product = await newProduct(app);
    const order = (await app.post('/api/orders', { customerId: await customerId(), note: '', source: 'web' })).json;
    const line = await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    expect(line.status).toBe(201);
    expect(line.json.source).toBe('web');
    const listed = (await app.get('/api/orders')).json.orders.find((row: { id: number }) => row.id === order.id);
    expect(listed.source).toBe('web');
  });
});

describe('order delivery note in the API and the form', () => {
  const newCustomer = async () => (await app.post('/api/customers', CUSTOMER)).json;

  it('takes deliveryNote on POST /api/orders and returns it in the order', async () => {
    const customer = await newCustomer();
    const response = await app.post('/api/orders', {
      customerId: customer.id,
      note: '',
      deliveryNote: 'Ring at the back door',
    });
    expect(response.status).toBe(201);
    expect(response.json.deliveryNote).toBe('Ring at the back door');
  });

  it('gives deliveryNote null on POST /api/orders without one', async () => {
    const customer = await newCustomer();
    const response = await app.post('/api/orders', { customerId: customer.id, note: '' });
    expect(response.status).toBe(201);
    expect(response.json.deliveryNote).toBeNull();
  });

  it('refuses a deliveryNote of 201 characters on POST /api/orders', async () => {
    const customer = await newCustomer();
    const response = await app.post('/api/orders', {
      customerId: customer.id,
      note: '',
      deliveryNote: 'x'.repeat(201),
    });
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe('invalid_input');
  });

  it('saves a padded deliveryNote trimmed', async () => {
    const customer = await newCustomer();
    const response = await app.post('/api/orders', {
      customerId: customer.id,
      note: '',
      deliveryNote: '  Side gate  ',
    });
    expect(response.json.deliveryNote).toBe('Side gate');
  });

  it('saves the deliveryNote sent with the new-order form', async () => {
    const customer = await newCustomer();
    const created = await app.form('/orders', {
      customerId: String(customer.id),
      note: '',
      deliveryNote: 'Ring twice',
    });
    expect(created.status).toBe(303);
    const id = Number(created.location.split('/').pop());
    expect((await getOrder(app.db.pool, id)).deliveryNote).toBe('Ring twice');
  });

  it('documents deliveryNote in the Orders section of docs/api.md', async () => {
    const docs = await readFile(new URL('../docs/api.md', import.meta.url), 'utf8');
    const start = docs.indexOf('## Orders');
    const section = docs.slice(start, docs.indexOf('## Returns'));
    expect(start).toBeGreaterThanOrEqual(0);
    expect(section).toContain('deliveryNote');
    const row = section.split('\n').find((line) => line.startsWith('| `POST /api/orders` |'));
    expect(row).toContain('deliveryNote');
    expect(row).toContain('at most 200 characters');
  });
});

describe('order delivery note on the pages', () => {
  it('has a delivery note input on the new-order form', async () => {
    const page = (await app.get('/orders/new')).text;
    expect(page).toContain('name="deliveryNote" maxlength="200"');
  });

  it('shows the delivery note on the order page, escaped', async () => {
    const customer = await newOrder(app);
    const order = await createOrder(app.db.pool, customer.customerId, '', 'Back <b>gate</b>');
    const page = (await app.get(`/orders/${order.id}`)).text;
    expect(page).toContain('<dt>Delivery note</dt>');
    expect(page).toContain('Back &lt;b&gt;gate&lt;/b&gt;');
    expect(page).not.toContain('<b>gate</b>');
  });

  it('shows no delivery note entry on the order page when there is none', async () => {
    const order = await newOrder(app);
    const page = (await app.get(`/orders/${order.id}`)).text;
    expect(page).not.toContain('<dt>Delivery note</dt>');
  });
});

describe('order delivery note in the store', () => {
  it('stores the delivery note and returns it from getOrder', async () => {
    const customer = await newOrder(app);
    const order = await createOrder(app.db.pool, customer.customerId, '', 'Ring at the back door');
    expect(order.deliveryNote).toBe('Ring at the back door');
    expect((await getOrder(app.db.pool, order.id)).deliveryNote).toBe('Ring at the back door');
  });

  it('gives null when an order is created without a delivery note', async () => {
    const customer = await newOrder(app);
    const order = await createOrder(app.db.pool, customer.customerId, 'no note');
    expect(order.deliveryNote).toBeNull();
    expect((await getOrder(app.db.pool, order.id)).deliveryNote).toBeNull();
  });
});

describe('order page and invoice', () => {
  let stub: Running;
  let invoiceApp: TestApp;
  beforeAll(async () => {
    stub = await startInvoiceService();
    invoiceApp = await startApp({ invoiceServiceUrl: stub.url });
  });
  afterAll(async () => {
    await invoiceApp.stop();
    await stub.stop();
  });

  it('gives the invoice id and number in the order JSON', async () => {
    const product = await newProduct(invoiceApp, { stock: 5 });
    const draft = await newOrder(invoiceApp);
    expect(draft).toMatchObject({ invoiceId: null, invoiceNumber: null });
    const order = await placedOrder(invoiceApp, product.id);
    const invoice = (await invoiceApp.post(`/api/orders/${order.id}/invoice`)).json;
    const shipped = await invoiceApp.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect(shipped.status).toBe(200);
    expect(shipped.json).toMatchObject({ invoiceId: invoice.id, invoiceNumber: invoice.number });
  });

  it('gives a null invoice id and number on the add-line, place and cancel responses without an invoice', async () => {
    const product = await newProduct(invoiceApp, { stock: 5 });
    const order = await newOrder(invoiceApp);
    const added = await invoiceApp.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    expect(added.status).toBe(201);
    expect(added.json).toMatchObject({ invoiceId: null, invoiceNumber: null });
    const placed = await invoiceApp.post(`/api/orders/${order.id}/place`);
    expect(placed.status).toBe(200);
    expect(placed.json).toMatchObject({ invoiceId: null, invoiceNumber: null });
    const cancelled = await send(invoiceApp, 'POST', `/api/orders/${order.id}/cancel`, await adminSession(invoiceApp));
    expect(cancelled.status).toBe(200);
    expect(cancelled.json).toMatchObject({ status: 'cancelled', invoiceId: null, invoiceNumber: null });
  });

  it('shows the amounts of the invoice for placed and shipped orders', async () => {
    const wide = await newProduct(invoiceApp, { priceCents: 333, taxRate: 1500, stock: 10 });
    const narrow = await newProduct(invoiceApp, { priceCents: 25, taxRate: 1000, stock: 10 });
    for (const shipped of [false, true]) {
      const order = await newOrder(invoiceApp);
      for (const productId of [wide.id, narrow.id]) {
        await invoiceApp.post(`/api/orders/${order.id}/lines`, { productId, quantity: 1 });
      }
      await invoiceApp.post(`/api/orders/${order.id}/place`);
      if (shipped) expect((await invoiceApp.post(`/api/orders/${order.id}/ship`, SHIPMENT)).status).toBe(200);
      const created = await invoiceApp.post(`/api/orders/${order.id}/invoice`);
      expect(created.status).toBe(201);

      const page = (await invoiceApp.get(`/orders/${order.id}`)).text;
      const amounts: [string, number][] = [
        ['Net, with shipping', created.json.netCents],
        ['Tax', created.json.taxCents],
        ['Total', created.json.totalCents],
      ];
      for (const [label, cents] of amounts) {
        const amount = formatCents(cents).replace('.', '\\.');
        expect(page).toMatch(new RegExp(`<dt>${label}</dt>\\s*<dd>${amount}</dd>`));
      }
    }
  });
});

describe('order pages', () => {
  it('links the CSV export from the orders list', async () => {
    const page = (await app.get('/orders')).text;
    expect(page).toContain('href="/api/orders.csv"');
    expect(page).toContain('Download CSV');
  });

  it('takes an order from new to shipped through the forms', async () => {
    const product = await newProduct(app, { name: 'Steel <bracket>', priceCents: 1999, stock: 8 });
    await newOrder(app);
    const customer = (await app.get('/api/customers')).json.customers[0];

    const start = await app.get('/orders/new');
    expect(start.text).toContain(customer.name);
    const created = await app.form('/orders', { customerId: String(customer.id), note: 'Back door' });
    expect(created.status).toBe(303);
    const path = created.location;

    const added = await app.form(`${path}/lines`, { productId: String(product.id), quantity: '2' });
    expect(added.location).toBe(path);
    let page = await app.get(path);
    expect(page.text).toContain('Steel &lt;bracket&gt;');
    expect(page.text).toContain('19.99');
    expect(page.text).toContain('Back door');

    await app.form(`${path}/place`);
    expect((await app.form(`${path}/ship`, SHIPMENT)).status).toBe(303);
    page = await app.get(path);
    expect(page.text).toContain('shipped');
    expect(page.text).toContain(SHIPMENT.trackingCode);
    expect((await app.get('/orders')).text).toContain(`href="${path}"`);
  });

  it('shows the reason when a button does not work', async () => {
    const order = await newOrder(app);
    const response = await app.form(`/orders/${order.id}/place`);
    expect(response.status).toBe(409);
    expect(response.text).toContain('no lines');
  });

  it.each(['0', '-5'])('shows the reason when a quantity of %s is typed into the form', async (quantity) => {
    const probe = await newProduct(app, { name: 'Quantity probe' });
    const order = await newOrder(app);
    const response = await app.form(`/orders/${order.id}/lines`, { productId: String(probe.id), quantity });
    expect(response.status).toBe(400);
    expect(response.text).toContain('Quantity must be at least 1');
    await expectNoProbeLine(order.id);
  });

  it('adds a line with quantity 1 through the order form', async () => {
    const product = await newProduct(app);
    const order = await newOrder(app);
    const response = await app.form(`/orders/${order.id}/lines`, { productId: String(product.id), quantity: '1' });
    expect(response.status).toBe(303);
    expect(response.location).toBe(`/orders/${order.id}`);
  });

  it('shows the net with shipping, the tax and the total on every status', async () => {
    const product = await newProduct(app, { priceCents: 1000, taxRate: 2000, stock: 10 });
    const withLine = async () => {
      const order = await newOrder(app);
      await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 2 });
      return `/orders/${order.id}`;
    };
    const draft = await withLine();
    const placed = await withLine();
    await app.form(`${placed}/place`);
    const shipped = await withLine();
    await app.form(`${shipped}/place`);
    await app.form(`${shipped}/ship`, SHIPMENT);
    const cancelled = await withLine();
    await app.form(`${cancelled}/cancel`);

    for (const path of [draft, placed, shipped, cancelled]) {
      const page = (await app.get(path)).text;
      // goods 2000 (under 100.00, so 7.50 shipping), tax 400 (20% of 2000), total 2750 + 400
      expect(page).toMatch(
        /Net, with shipping<\/dt>\s*<dd>27\.50<\/dd>\s*<dt>Shipping<\/dt>\s*<dd>7\.50<\/dd>\s*<dt>Tax<\/dt>\s*<dd>4\.00<\/dd>\s*<dt>Total<\/dt>\s*<dd>31\.50<\/dd>/,
      );
      const summary = page.slice(page.indexOf('</table>'), page.indexOf('<div class="actions">'));
      expect((summary.match(/<dt>/g) ?? []).length).toBe(4);
    }
  });

  it('shows 0.00 net, tax and total for a draft with no lines, with no shipping', async () => {
    const order = await newOrder(app);
    const page = (await app.get(`/orders/${order.id}`)).text;
    // an order without lines has no shipping: net, shipping, tax and total are all 0
    expect(page).toMatch(
      /Net, with shipping<\/dt>\s*<dd>0\.00<\/dd>\s*<dt>Shipping<\/dt>\s*<dd>0\.00<\/dd>\s*<dt>Tax<\/dt>\s*<dd>0\.00<\/dd>\s*<dt>Total<\/dt>\s*<dd>0\.00<\/dd>/,
    );
    expect(page).not.toContain('7.50');
  });

  it('rounds the tax half up, to the cent', async () => {
    const product = await newProduct(app, { priceCents: 25, taxRate: 1000, stock: 10 });
    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    // net 25 + 750 shipping = 775; tax 25 * 10% = 2.5 cents, rounded half up to 3; total 778
    const page = (await app.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(
      /Net, with shipping<\/dt>\s*<dd>7\.75<\/dd>\s*<dt>Shipping<\/dt>\s*<dd>7\.50<\/dd>\s*<dt>Tax<\/dt>\s*<dd>0\.03<\/dd>\s*<dt>Total<\/dt>\s*<dd>7\.78<\/dd>/,
    );
  });

  it('shows the total column and a sort link for each column of the order list', async () => {
    const list = (await app.get('/orders')).text;
    for (const key of ['date', 'customer', 'total']) {
      expect(list).toContain(`href="/orders?sort=${key}"`);
    }
    expect(list).toContain('<th class="number"><a href="/orders?sort=total">Total</a></th>');
  });
});

describe('the Lines column', () => {
  /** The Lines cell of one order's row: the number cell right before the Total cell. */
  function linesOf(text: string, orderId: number): string | undefined {
    const pattern = `<a href="/orders/${orderId}">#${orderId}</a></td>[\\s\\S]*?<td class="number">([^<]*)</td>\\s*<td class="number">`;
    return new RegExp(pattern).exec(text)?.[1];
  }

  it('shows the Lines header between Delivery and Total', async () => {
    const list = (await app.get('/orders')).text;
    expect(list).toMatch(
      /<th>Delivery<\/th>\s*<th class="number">Lines<\/th>\s*<th class="number"><a href="\/orders\?sort=total">Total<\/a><\/th>/,
    );
  });

  it('shows the number of lines, not the sum of quantities', async () => {
    const first = await newProduct(app, { priceCents: 100 });
    const second = await newProduct(app, { priceCents: 200 });
    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: first.id, quantity: 2 });
    await app.post(`/api/orders/${order.id}/lines`, { productId: second.id, quantity: 5 });
    expect(linesOf((await app.get('/orders')).text, order.id)).toBe('2');
  });

  it('shows 0 for an order with no lines', async () => {
    const order = await newOrder(app);
    expect(linesOf((await app.get('/orders')).text, order.id)).toBe('0');
  });
});

describe('order list sorting', () => {
  /** The rows of the order list: order id, customer name and the Total cell (the last number cell of the row). */
  function listed(text: string) {
    const rows = text.matchAll(
      /<td><a href="\/orders\/(\d+)">#\d+<\/a><\/td>\s*<td class="name">([^<]*)<\/td>[\s\S]*?<td class="number">([^<]*)<\/td>\s*<\/tr>/g,
    );
    return [...rows].map((row) => ({ id: Number(row[1]), customer: row[2]!, total: row[3]! }));
  }

  // Created in the order beta, Alpha, gamma. Totals: Alpha 11250, gamma 4350, beta 1950 (cents).
  let created: number[] = [];
  beforeAll(async () => {
    const cheap = await newProduct(app, { priceCents: 1000, taxRate: 2000, stock: 100 });
    const dear = await newProduct(app, { priceCents: 5000, taxRate: 500, stock: 100 });
    const plan = [
      ['beta', cheap.id, 1],
      ['Alpha', dear.id, 2],
      ['gamma', cheap.id, 3],
    ] as const;
    for (const [name, productId, quantity] of plan) {
      const customer = (await app.post('/api/customers', { ...CUSTOMER, name })).json;
      const order = (await app.post('/api/orders', { customerId: customer.id, note: '' })).json;
      await app.post(`/api/orders/${order.id}/lines`, { productId, quantity });
      created.push(order.id);
    }
  });

  /** The rows of this block only, in the order the page lists them. */
  async function rowsOf(path: string) {
    const response = await app.get(path);
    expect(response.status).toBe(200);
    const rows = listed(response.text).filter((row) => created.includes(row.id));
    expect(rows).toHaveLength(3);
    return rows;
  }

  it('sorts by customer name, ignoring case', async () => {
    const rows = await rowsOf('/orders?sort=customer');
    expect(rows.map((row) => row.customer)).toEqual(['Alpha', 'beta', 'gamma']);
  });

  it('sorts by total, highest first', async () => {
    const rows = await rowsOf('/orders?sort=total');
    expect(rows.map((row) => row.id)).toEqual([created[1], created[2], created[0]]);
  });

  it('sorts by date, newest first', async () => {
    const rows = await rowsOf('/orders?sort=date');
    expect(rows.map((row) => row.id)).toEqual([created[2], created[1], created[0]]);
  });

  it('lists newest first with no sort, an empty, an unknown or a repeated sort', async () => {
    const newest = [created[2], created[1], created[0]];
    for (const path of ['/orders', '/orders?sort=', '/orders?sort=unknown', '/orders?sort=total&sort=customer']) {
      const rows = await rowsOf(path);
      expect(rows.map((row) => row.id)).toEqual(newest);
    }
    const page = listed((await app.get('/orders')).text).map((row) => row.id);
    const api = (await app.get('/api/orders')).json.orders.map((order: { id: number }) => order.id);
    // The page holds the first 50 orders of the same order as the API, which lists them all.
    expect(page).toEqual(api.slice(0, 50));
  });

  it('shows in the Total column the total of the order page', async () => {
    const rows = await rowsOf('/orders');
    // The middle order has goods of 105.00 net, so it ships free and its total is the goods.
    expect(rows.map((row) => row.total)).toEqual([formatCents(4350), formatCents(10500), formatCents(1950)]);
    for (const row of rows) {
      const page = (await app.get(`/orders/${row.id}`)).text;
      expect(row.total).toBe(page.match(/<dt>Total<\/dt>\s*<dd>([^<]*)<\/dd>/)![1]);
    }
  });

  it('keeps the API list as it was: the same fields, newest first', async () => {
    const orders = (await app.get('/api/orders')).json.orders;
    const fields = [
      'createdAt',
      'customerId',
      'customerName',
      'deliveryDate',
      'discountCode',
      'id',
      'note',
      'placedAt',
      'source',
      'status',
      'warehouseId',
      'warehouseName',
    ];
    for (const order of orders) expect(Object.keys(order).sort()).toEqual(fields);
    const ids = orders.map((order: { id: number }) => order.id);
    expect(ids).toEqual([...ids].sort((a: number, b: number) => b - a));
    // The values of the orders seeded in this block, newest first: gamma, Alpha, beta.
    const seeded = orders.filter((order: { id: number }) => created.includes(order.id));
    expect(seeded).toEqual(
      [
        [created[2], 'gamma'],
        [created[1], 'Alpha'],
        [created[0], 'beta'],
      ].map(([id, customerName]) =>
        expect.objectContaining({ id, customerName, status: 'draft', note: '', deliveryDate: null }),
      ),
    );
  });
});

describe('order list customer search', () => {
  const NAMES = [
    'Miller & Sons',
    'Ann Mill',
    'Smith',
    '100% Pure',
    '1000 Pure',
    'a_b Ltd',
    'axb Ltd',
    'C:\\Back\\slash',
    "O'Neil",
  ] as const;
  // One order per customer created in this block; the database is shared, so other customers may match too.
  const customerIds = new Map<string, number>();
  const orderIds = new Map<string, number>();
  beforeAll(async () => {
    for (const name of NAMES) {
      const customer = (await app.post('/api/customers', { ...CUSTOMER, name })).json;
      const order = (await app.post('/api/orders', { customerId: customer.id, note: '' })).json;
      customerIds.set(name, customer.id);
      orderIds.set(name, order.id);
    }
  });

  /** The ids of the orders of this block that the search returns, in the order listed. */
  async function found(nameContains?: string, customerId?: number): Promise<string[]> {
    const rows = await listOrders(app.db.pool, customerId, nameContains);
    const mine = new Map([...orderIds].map(([name, id]) => [id, name]));
    return rows.map((row) => mine.get(row.id)).filter((name): name is string => name !== undefined);
  }

  it('finds the customers whose name contains the text, ignoring letter case', async () => {
    for (const text of ['mill', 'MILL', 'Mill']) {
      expect((await found(text)).sort()).toEqual(['Ann Mill', 'Miller & Sons']);
    }
  });

  it('matches a literal percent sign, underscore and backslash', async () => {
    expect(await found('100%')).toEqual(['100% Pure']);
    expect(await found('a_b')).toEqual(['a_b Ltd']);
    expect(await found('\\')).toEqual(['C:\\Back\\slash']);
  });

  it('matches a name with an apostrophe as text', async () => {
    expect(await found("o'neil")).toEqual(["O'Neil"]);
  });

  it('keeps the search in each sort link, escaped', async () => {
    const page = (await app.get('/orders?customer=Miller%20%26%20Sons')).text;
    expect(page).toContain('href="/orders?sort=customer&amp;customer=Miller%20%26%20Sons"');
    expect(page).toContain('href="/orders?sort=date&amp;customer=Miller%20%26%20Sons"');
    expect(page).toContain('href="/orders?sort=total&amp;customer=Miller%20%26%20Sons"');
  });

  it('keeps the search when the list is sorted', async () => {
    const page = (await app.get('/orders?sort=total&customer=mill')).text;
    expect(pageIds(page).sort()).toEqual(['Ann Mill', 'Miller & Sons']);
    expect(page).toContain('href="/orders?sort=total&amp;customer=mill"');
  });

  it('keeps the search text unchanged in the form when it has no spaces', async () => {
    expect((await app.get('/orders?customer=Smith')).text).toContain('value="Smith">');
  });

  // Not a failing-first test: the API and the CSV already ignore the query. It guards against a regression.
  it('leaves the API list and the CSV export whole under a customer search', async () => {
    const api = (await app.get('/api/orders?customer=mill')).json.orders.map((order: { id: number }) => order.id);
    expect(api).toEqual(expect.arrayContaining([...orderIds.values()]));
    const csv = (await app.get('/api/orders.csv?customer=mill')).text;
    expect(csv).toContain('Smith');
    expect(csv).toContain('Miller');
  });

  it('keeps only the orders of the customer id when both are given', async () => {
    const miller = customerIds.get('Miller & Sons');
    const smith = customerIds.get('Smith');
    expect(await found('mill', miller)).toEqual(['Miller & Sons']);
    expect(await found('mill', smith)).toEqual([]);
  });

  it('returns every order when there is no search text', async () => {
    const all = await found();
    expect(all.sort()).toEqual([...NAMES].sort());
    expect((await found('')).sort()).toEqual([...NAMES].sort());
  });

  /** The ids of the orders of this block that a list page shows, in the order listed. */
  function pageIds(text: string): string[] {
    const mine = new Map([...orderIds].map(([name, id]) => [id, name]));
    const shown = [...text.matchAll(/<td><a href="\/orders\/(\d+)">#\d+<\/a><\/td>/g)].map((match) => Number(match[1]));
    return shown.map((id) => mine.get(id)).filter((name): name is string => name !== undefined);
  }

  it('shows only the matching orders on the staff list', async () => {
    const page = (await app.get('/orders?customer=mill')).text;
    expect(pageIds(page).sort()).toEqual(['Ann Mill', 'Miller & Sons']);
  });

  it('shows the full list for an empty or spaces-only search', async () => {
    for (const path of ['/orders?customer=', '/orders?customer=%20%20']) {
      expect(pageIds((await app.get(path)).text).sort()).toEqual([...NAMES].sort());
    }
  });

  it('uses the first customer value when the parameter is repeated', async () => {
    const page = (await app.get('/orders?customer=mill&customer=smith')).text;
    expect(pageIds(page).sort()).toEqual(['Ann Mill', 'Miller & Sons']);
  });

  it('shows the trimmed search text in the search field, escaped', async () => {
    const page = (await app.get('/orders?customer=%20%20Mill%20')).text;
    expect(page).toContain('<input name="customer" maxlength="100" value="Mill">');
    const quoted = (await app.get('/orders?customer=%22%3C%26')).text;
    expect(quoted).toContain('value="&quot;&lt;&amp;"');
  });

  it('answers a search with a NUL character with an empty list, not a server error', async () => {
    const page = await app.get('/orders?customer=%00');
    expect(page.status).toBe(200);
    expect(pageIds(page.text)).toEqual([]);
    const mixed = await app.get('/orders?customer=mill%00');
    expect(mixed.status).toBe(200);
    expect(pageIds(mixed.text)).toEqual([]);
  });

  it('keeps a customer account to its own orders under a search', async () => {
    const ann = customerIds.get('Ann Mill')!;
    const email = 'search-ann-mill@example.com';
    const accountId = await createAccount(app.db.pool, email, await hashPassword('customer-secret'), 'customer', ann);
    const token = await createSession(app.db.pool, accountId);

    const other = await send(app, 'GET', '/orders?customer=Miller', token);
    expect(other.status).toBe(200);
    expect(pageIds(other.text)).toEqual([]);

    const own = await send(app, 'GET', '/orders?customer=mill', token);
    expect(own.status).toBe(200);
    expect(pageIds(own.text)).toEqual(['Ann Mill']);
    expect(own.text).toContain('<input name="customer" maxlength="100" value="mill">');
  });
});
