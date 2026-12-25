import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { invoiceShippingCents } from '../src/invoices/store.js';
import { listInvoiceTotalsOf } from '../src/orders/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { startRecordingService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, placedOrder } from './helpers/orders.js';

describe('invoice shipping', () => {
  const goods = [{ quantity: 1, unitPriceCents: 1000, taxRate: 0 }];

  it('is the stored net less the goods of a light invoice', () => {
    expect(invoiceShippingCents({ netCents: 1750, taxCents: 0, totalCents: 1750 }, goods)).toBe(750);
  });

  it('is the stored net less the goods of a heavy invoice', () => {
    expect(invoiceShippingCents({ netCents: 2500, taxCents: 0, totalCents: 2500 }, goods)).toBe(1500);
  });
});

describe('invoice totals of many orders', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
  });
  afterAll(() => app.stop());

  it('gives the invoice of each invoiced order, no entry for an order without one, and nothing for no ids', async () => {
    const product = await newProduct(app, { priceCents: 1000, taxRate: 0, stock: 10 });
    const invoiced = await placedOrder(app, product.id);
    const plain = await newOrder(app);
    await app.db.pool.query(
      `INSERT INTO invoices (number, order_id, net_cents, tax_cents, total_cents, issued_at)
       VALUES ('INV-TEST-00001', $1, 1750, 0, 1750, now())`,
      [invoiced.id],
    );

    const totals = await listInvoiceTotalsOf(app.db.pool, [invoiced.id, plain.id]);
    expect([...totals.keys()]).toEqual([invoiced.id]);
    expect(totals.get(invoiced.id)).toMatchObject({
      orderId: invoiced.id,
      number: 'INV-TEST-00001',
      netCents: 1750,
      taxCents: 0,
      totalCents: 1750,
    });
    expect((await listInvoiceTotalsOf(app.db.pool, [])).size).toBe(0);
  });
});

/** The CSV row of one order, by its id. */
const csvRowOf = (text: string, id: number) => text.split('\r\n').find((line) => line.startsWith(`${id},`)) ?? '';

/** The Total cell of one order in the order list. */
const listedTotalOf = (text: string, id: number) =>
  text.match(new RegExp(`<td><a href="/orders/${id}">#${id}</a></td>[\\s\\S]*?<td class="number">([^<]*)</td>\\s*</tr>`))?.[1];

describe('heavy orders, not invoiced', () => {
  let stub: Running & { requests: any[] };
  let app: TestApp;
  beforeAll(async () => {
    stub = await startRecordingService();
    app = await startApp({ invoiceServiceUrl: stub.url });
  });
  afterAll(async () => {
    await app.stop();
    await stub.stop();
  });

  it('charges 15.00 shipping on the order page, the list and the CSV, with the total that includes it', async () => {
    // goods 1000, tax 200 (20 percent); shipping 1500 as the goods weigh 30,001 g
    const product = await newProduct(app, { priceCents: 1000, taxRate: 2000, stock: 10, weightGrams: 30001 });
    const order = await placedOrder(app, product.id);

    const page = (await app.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(
      /<dt>Net, with shipping<\/dt>\s*<dd>25\.00<\/dd>\s*<dt>Shipping<\/dt>\s*<dd>15\.00<\/dd>\s*<dt>Tax<\/dt>\s*<dd>2\.00<\/dd>\s*<dt>Total<\/dt>\s*<dd>27\.00<\/dd>/,
    );
    expect(listedTotalOf((await app.get('/orders')).text, order.id)).toBe('27.00');
    expect(csvRowOf((await app.get('/api/orders.csv')).text, order.id)).toMatch(/,27\.00$/);
  });

  it('shows the 15.00 shipping on the invoice and the printed invoice, which sends it to the service', async () => {
    const product = await newProduct(app, { priceCents: 1000, taxRate: 2000, stock: 10, weightGrams: 30001 });
    const order = await placedOrder(app, product.id);

    const before = stub.requests.length;
    const created = await app.post(`/api/orders/${order.id}/invoice`);
    expect(created.status).toBe(201);
    expect(created.json).toMatchObject({ netCents: 2500, taxCents: 200, totalCents: 2700 });
    const invoicePage = (await app.get(`/invoices/${created.json.id}`)).text;
    expect(invoicePage).toMatch(/<dt>Shipping<\/dt>\s*<dd>15\.00<\/dd>/);

    const printed = await app.get(`/invoices/${created.json.id}/print`);
    expect(printed.status).toBe(200);
    expect(printed.text).toContain('<tr><th>Shipping</th><td class="number">15.00</td></tr>');
    expect(stub.requests.slice(before).map((request) => request.shipping_cents)).toEqual([1500, 1500]);
  });
});

describe('heavy orders invoiced before the change', () => {
  let stub: Running & { requests: any[] };
  let app: TestApp;
  beforeAll(async () => {
    stub = await startRecordingService();
    app = await startApp({ invoiceServiceUrl: stub.url });
  });
  afterAll(async () => {
    await app.stop();
    await stub.stop();
  });

  it('shows the invoice totals everywhere, and prints it with 7.50 shipping', async () => {
    // Made before the heavy rate: net 1750 = goods 1000 + 750 shipping, tax 200, total 1950.
    const product = await newProduct(app, { priceCents: 1000, taxRate: 2000, stock: 10, weightGrams: 30001 });
    const order = await placedOrder(app, product.id);
    const inserted = await app.db.pool.query(
      `INSERT INTO invoices (number, order_id, net_cents, tax_cents, total_cents, issued_at)
       VALUES ('INV-OLD-00001', $1, 1750, 200, 1950, now()) RETURNING id`,
      [order.id],
    );

    const page = (await app.get(`/orders/${order.id}`)).text;
    expect(page).toMatch(
      /<dt>Net, with shipping<\/dt>\s*<dd>17\.50<\/dd>\s*<dt>Shipping<\/dt>\s*<dd>7\.50<\/dd>\s*<dt>Tax<\/dt>\s*<dd>2\.00<\/dd>\s*<dt>Total<\/dt>\s*<dd>19\.50<\/dd>/,
    );
    expect(listedTotalOf((await app.get('/orders')).text, order.id)).toBe('19.50');
    expect(csvRowOf((await app.get('/api/orders.csv')).text, order.id)).toMatch(/,19\.50$/);

    const before = stub.requests.length;
    const printed = await app.get(`/invoices/${inserted.rows[0].id}/print`);
    expect(printed.status).toBe(200);
    expect(printed.text).not.toContain('totals_differ');
    expect(stub.requests.slice(before).map((request) => request.shipping_cents)).toEqual([750]);
  });
});
