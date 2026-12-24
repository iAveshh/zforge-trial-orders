import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deliveryDate } from '../src/orders/delivery.js';
import { formatCents } from '../src/shared/text.js';
import { startApp, type TestApp } from './helpers/app.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, placedOrder, SHIPMENT, stockOf } from './helpers/orders.js';

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.stop());

/** The order page must not show the probe product as a line: a refused quantity saves nothing. */
const expectNoProbeLine = async (orderId: number) =>
  expect((await app.get(`/orders/${orderId}`)).text).not.toContain('<td class="name">Quantity probe</td>');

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

  it('sets the delivery date when the order is placed', async () => {
    const product = await newProduct(app);
    const order = await placedOrder(app, product.id);
    expect(order.status).toBe('placed');
    expect(order.deliveryDate).toBe(deliveryDate(new Date(order.placedAt)));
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
    expect(await stockOf(app, product.id)).toBe(3);
  });

  it('ships nothing when one product is short', async () => {
    const plenty = await newProduct(app, { stock: 10 });
    const short = await newProduct(app, { stock: 1 });
    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: plenty.id, quantity: 2 });
    await app.post(`/api/orders/${order.id}/lines`, { productId: short.id, quantity: 2 });
    await app.post(`/api/orders/${order.id}/place`);
    const response = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('not_enough_stock');
    expect(await stockOf(app, plenty.id)).toBe(10);
    expect(await stockOf(app, short.id)).toBe(1);
  });

  it('ships only one of two orders for the last item at the same moment', async () => {
    for (let round = 0; round < 5; round += 1) {
      const product = await newProduct(app, { stock: 1 });
      const orders = [await placedOrder(app, product.id), await placedOrder(app, product.id)];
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
      expect((await app.post(`/api/orders/${order.id}/cancel`)).json.status).toBe('cancelled');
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
    const stored = await invoiceApp.db.pool.query('SELECT number FROM invoices WHERE order_id = $1', [order.id]);
    expect(shipped.json.invoiceNumber).toBe(stored.rows[0].number);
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
    const cancelled = await invoiceApp.post(`/api/orders/${order.id}/cancel`);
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
      // net 2000 + 750 shipping, tax 400 (20% of 2000), total 2750 + 400
      expect(page).toMatch(
        /Net, with shipping<\/dt>\s*<dd>27\.50<\/dd>\s*<dt>Tax<\/dt>\s*<dd>4\.00<\/dd>\s*<dt>Total<\/dt>\s*<dd>31\.50<\/dd>/,
      );
      const summary = page.slice(page.indexOf('</table>'), page.indexOf('<div class="actions">'));
      expect((summary.match(/<dt>/g) ?? []).length).toBe(3);
    }
  });

  it('rounds the tax half up, to the cent', async () => {
    const product = await newProduct(app, { priceCents: 25, taxRate: 1000, stock: 10 });
    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: product.id, quantity: 1 });
    // net 25 + 750 shipping = 775; tax 25 * 10% = 2.5 cents, rounded half up to 3; total 778
    const page = (await app.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(
      /Net, with shipping<\/dt>\s*<dd>7\.75<\/dd>\s*<dt>Tax<\/dt>\s*<dd>0\.03<\/dd>\s*<dt>Total<\/dt>\s*<dd>7\.78<\/dd>/,
    );
  });
});
