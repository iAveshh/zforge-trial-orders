import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { send } from './helpers/access.js';
import { adminSession, startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { startInvoiceService, startRecordingService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

let service: Running;
let app: TestApp;
let productId: number;
beforeAll(async () => {
  service = await startInvoiceService();
  app = await startApp({ invoiceServiceUrl: service.url });
  productId = (await newProduct(app, { priceCents: 1250, taxRate: 2000, stock: 100 })).id;
});
afterAll(async () => {
  await app.stop();
  await service.stop();
});

const year = new Date().getUTCFullYear();
const numberAt = (position: number) => `INV-${year}-${String(position).padStart(5, '0')}`;
const invoiceFor = (orderId: number) => app.post(`/api/orders/${orderId}/invoice`);
const newInvoice = async () => (await invoiceFor((await placedOrder(app, productId, 2)).id)).json;
const pay = (invoiceId: number, cardToken: unknown) => app.post(`/api/invoices/${invoiceId}/pay`, { cardToken });
const payments = async (invoiceId: number) =>
  (await app.db.pool.query('SELECT status, amount_cents FROM payments WHERE invoice_id = $1 ORDER BY id', [invoiceId]))
    .rows;
const count = async () => (await app.db.pool.query('SELECT count(*) AS n FROM invoices')).rows[0].n as number;

describe('invoices', () => {
  it('numbers invoices made at the same moment without a gap or a repeat', async () => {
    const orders = [];
    for (let i = 0; i < 12; i += 1) orders.push(await placedOrder(app, productId));
    const before = await count();
    // Two of them are asked for twice: the refused calls must not use up a number.
    const responses = await Promise.all([...orders, orders[0], orders[5]].map((order) => invoiceFor(order.id)));
    const made = responses.filter((response) => response.status === 201);
    expect(made).toHaveLength(12);
    expect(responses.filter((response) => response.status === 409)).toHaveLength(2);
    expect(made.map((response) => response.json.number).sort()).toEqual(orders.map((_, i) => numberAt(before + i + 1)));
  });

  it('saves the totals with shipping', async () => {
    const before = await count();
    const invoice = await newInvoice();
    expect(invoice).toMatchObject({
      number: numberAt(before + 1),
      netCents: 3250,
      taxCents: 500,
      totalCents: 3750,
      status: 'open',
    });
  });

  it('can be made for a shipped order', async () => {
    const order = await placedOrder(app, productId);
    await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect((await invoiceFor(order.id)).status).toBe(201);
  });

  it('cannot be made for a draft or a cancelled order', async () => {
    const draft = await newOrder(app);
    const cancelled = await placedOrder(app, productId);
    await send(app, 'POST', `/api/orders/${cancelled.id}/cancel`, await adminSession(app));
    for (const order of [draft, cancelled]) expect((await invoiceFor(order.id)).status).toBe(409);
    expect((await invoiceFor(999999)).status).toBe(404);
  });

  it('keeps an invoiced order from being cancelled', async () => {
    const order = await placedOrder(app, productId);
    await invoiceFor(order.id);
    const response = await send(app, 'POST', `/api/orders/${order.id}/cancel`, await adminSession(app));
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('invoiced');
  });
});

describe('payments', () => {
  it('pays the whole invoice', async () => {
    const invoice = await newInvoice();
    const response = await pay(invoice.id, 'tok_ok');
    expect(response.status).toBe(200);
    expect(response.json.invoice.status).toBe('paid');
    expect(response.json.payment).toMatchObject({ status: 'succeeded', amountCents: 3750 });
  });

  it('refuses to pay a paid invoice again', async () => {
    const invoice = await newInvoice();
    await pay(invoice.id, 'tok_ok');
    const again = await pay(invoice.id, 'tok_ok');
    expect(again.status).toBe(409);
    expect(again.json.error.code).toBe('already_paid');
    expect(await payments(invoice.id)).toHaveLength(1);
  });

  it('takes the money once when two payments arrive together', async () => {
    const invoice = await newInvoice();
    const responses = await Promise.all([pay(invoice.id, 'tok_ok'), pay(invoice.id, 'tok_ok')]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await payments(invoice.id)).toEqual([{ status: 'succeeded', amount_cents: 3750 }]);
  });

  it('records a declined and a failed payment and leaves the invoice open', async () => {
    const invoice = await newInvoice();
    const declined = await pay(invoice.id, 'tok_declined');
    expect([declined.status, declined.json.error.code]).toEqual([409, 'payment_declined']);
    const failed = await pay(invoice.id, 'tok_error');
    expect([failed.status, failed.json.error.code]).toEqual([502, 'payment_failed']);
    expect((await payments(invoice.id)).map((payment) => payment.status)).toEqual(['declined', 'error']);
    expect((await pay(invoice.id, 'tok_ok')).status).toBe(200);
  });

  it('needs a card token and a known invoice', async () => {
    const invoice = await newInvoice();
    expect((await pay(invoice.id, '')).status).toBe(400);
    expect((await pay(999999, 'tok_ok')).status).toBe(404);
  });
});

describe('invoice shipping', () => {
  const shippingOf = async (invoiceId: number) =>
    (await app.db.pool.query('SELECT shipping_cents FROM invoices WHERE id = $1', [invoiceId])).rows[0]
      .shipping_cents as number;

  it('stores no shipping for goods of 100.00 net, and the total is the goods plus tax', async () => {
    const product = await newProduct(app, { priceCents: 10000, taxRate: 2000, stock: 100 });
    const invoice = (await invoiceFor((await placedOrder(app, product.id)).id)).json;
    expect(invoice).toMatchObject({ shippingCents: 0, netCents: 10000, taxCents: 2000, totalCents: 12000 });
    expect(await shippingOf(invoice.id)).toBe(0);
  });

  it('stores 7.50 shipping for goods of 99.99 net', async () => {
    const product = await newProduct(app, { priceCents: 9999, taxRate: 0, stock: 100 });
    const invoice = (await invoiceFor((await placedOrder(app, product.id)).id)).json;
    expect(invoice).toMatchObject({ shippingCents: 750, netCents: 10749, taxCents: 0, totalCents: 10749 });
    expect(await shippingOf(invoice.id)).toBe(750);
  });

  it('charges the invoice total of a free-shipping invoice, with no 7.50 added', async () => {
    const product = await newProduct(app, { priceCents: 10000, taxRate: 2000, stock: 100 });
    const invoice = (await invoiceFor((await placedOrder(app, product.id)).id)).json;
    const response = await pay(invoice.id, 'tok_ok');
    expect(response.status).toBe(200);
    expect(response.json.payment).toMatchObject({ status: 'succeeded', amountCents: 12000 });
  });

  it('shows a Shipping row of 0.00 on a free-shipping invoice, and 7.50 on the others', async () => {
    const product = await newProduct(app, { priceCents: 10000, taxRate: 2000, stock: 100 });
    const free = (await invoiceFor((await placedOrder(app, product.id)).id)).json;
    expect((await app.get(`/invoices/${free.id}`)).text).toMatch(/<dt>Shipping<\/dt>\s*<dd>0\.00<\/dd>/);
    const charged = await newInvoice();
    expect((await app.get(`/invoices/${charged.id}`)).text).toMatch(/<dt>Shipping<\/dt>\s*<dd>7\.50<\/dd>/);
  });

  it('prints an invoice with stored shipping of 7.50 for goods of 100.00 or more, without a totals mismatch', async () => {
    const product = await newProduct(app, { priceCents: 10000, taxRate: 2000, stock: 100 });
    const invoice = (await invoiceFor((await placedOrder(app, product.id)).id)).json;
    // An invoice made before the stored shipping existed: 7.50 is in its totals.
    await app.db.pool.query(
      'UPDATE invoices SET shipping_cents = 750, net_cents = 10750, total_cents = 12750 WHERE id = $1',
      [invoice.id],
    );
    const print = await app.get(`/invoices/${invoice.id}/print`);
    expect(print.status).toBe(200);
    expect(print.text).toContain('7.50');
  });
});

describe('invoice pages', () => {
  it('makes an invoice and pays it through the forms', async () => {
    const order = await placedOrder(app, productId, 2);
    const made = await app.form(`/orders/${order.id}/invoice`);
    expect(made.status).toBe(303);
    const path = made.location;
    const number = (await app.db.pool.query('SELECT number FROM invoices WHERE order_id = $1', [order.id])).rows[0]
      .number as string;
    expect((await app.get(`/orders/${order.id}`)).text).toContain(`<a href="${path}">Invoice ${number}</a>`);

    let page = await app.get(path);
    for (const text of [`INV-${year}-`, 'Blue widget', '32.50', '5.00', '37.50', 'open']) {
      expect(page.text).toContain(text);
    }
    expect((await app.form(`${path}/pay`, { cardToken: 'tok_declined' })).status).toBe(409);
    expect((await app.form(`${path}/pay`, { cardToken: 'tok_ok' })).location).toBe(path);
    page = await app.get(path);
    expect(page.text).toContain('paid');
    expect(page.text).not.toContain(`action="${path}/pay"`);

    const print = await app.get(`${path}/print`);
    expect(print.status).toBe(200);
    expect(print.text).toContain('Harbour Hardware');
    expect(print.text).toContain('37.50');
  });

  it('shows no invoice link for an order without an invoice', async () => {
    const draft = await newOrder(app);
    const placed = await placedOrder(app, productId);
    for (const order of [draft, placed]) {
      expect((await app.get(`/orders/${order.id}`)).text).not.toContain('href="/invoices/');
    }
  });

  it('answers 404 for an unknown invoice', async () => {
    for (const path of ['/invoices/999999', '/invoices/x', '/invoices/999999/print']) {
      expect((await app.get(path)).status).toBe(404);
    }
  });
});

describe('invoice requests', () => {
  let recording: Awaited<ReturnType<typeof startRecordingService>>;
  let own: TestApp;
  beforeAll(async () => {
    recording = await startRecordingService();
    own = await startApp({ invoiceServiceUrl: recording.url });
  });
  afterAll(async () => {
    await own.stop();
    await recording.stop();
  });

  it('sends the agreed-price facts of each line to the invoice service', async () => {
    const agreed = await newProduct(own, { code: 'REQ-1', priceCents: 1250 });
    const plain = await newProduct(own, { code: 'REQ-2', priceCents: 800 });
    const list = (await own.post('/api/price-lists', { name: 'Requests' })).json;
    await own.post(`/api/price-lists/${list.id}/prices`, { productId: agreed.id, priceCents: 1000 });
    const order = await newOrder(own);
    await own.post(`/api/customers/${order.customerId}/price-list`, { priceListId: list.id });
    await own.post(`/api/orders/${order.id}/lines`, { productId: agreed.id, quantity: 2 });
    await own.post(`/api/orders/${order.id}/lines`, { productId: plain.id, quantity: 1 });
    await own.post(`/api/orders/${order.id}/place`);

    expect((await own.post(`/api/orders/${order.id}/invoice`)).status).toBe(201);
    expect(recording.requests).toHaveLength(1);
    expect(recording.requests[0].lines).toEqual([
      expect.objectContaining({ unit_price_cents: 1000, agreed_price: true, normal_price_cents: 1250 }),
      expect.objectContaining({ unit_price_cents: 800, agreed_price: false, normal_price_cents: null }),
    ]);
  });
});

// The product of the golden copy, made once so that the other tests can use the same product code.
let golden: Promise<{ id: number }> | undefined;
const goldProduct = () => (golden ??= newProduct(app, { code: 'GOLD-1', priceCents: 1250 }));
const GOLDEN = new URL('./fixtures/invoice-page.golden.html', import.meta.url);
const tableOfLines = (html: string) => /<tbody>[\s\S]*?<\/tbody>/.exec(html)![0];

describe('invoice page golden copy', () => {
  // Made before agreed prices existed; the lines of this order are plain lines.
  it('keeps the table of lines of an order with plain lines as it was', async () => {
    const gold = await goldProduct();
    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: gold.id, quantity: 2 });
    await app.post(`/api/orders/${order.id}/lines`, { productId: gold.id, quantity: 1 });
    await app.post(`/api/orders/${order.id}/place`);
    const invoice = (await invoiceFor(order.id)).json;
    expect(tableOfLines((await app.get(`/invoices/${invoice.id}`)).text)).toBe(readFileSync(GOLDEN, 'utf8'));
  });
});

describe('agreed prices on the invoice page', () => {
  it('marks an agreed line with its normal price and leaves the other line as it is', async () => {
    const agreed = await newProduct(app, { code: 'AGR-1', priceCents: 1250 });
    const plain = await newProduct(app, { code: 'AGR-2', priceCents: 800 });
    const list = (await app.post('/api/price-lists', { name: 'Invoice page' })).json;
    await app.post(`/api/price-lists/${list.id}/prices`, { productId: agreed.id, priceCents: 1000 });
    const order = await newOrder(app);
    await app.post(`/api/customers/${order.customerId}/price-list`, { priceListId: list.id });
    await app.post(`/api/orders/${order.id}/lines`, { productId: agreed.id, quantity: 1 });
    await app.post(`/api/orders/${order.id}/lines`, { productId: plain.id, quantity: 1 });
    await app.post(`/api/orders/${order.id}/place`);

    const invoice = (await invoiceFor(order.id)).json;
    const page = (await app.get(`/invoices/${invoice.id}`)).text;
    expect(page).toContain('<td class="name">AGR-1 Blue widget<br>Agreed price, normal price 12.50</td>');
    expect(page.split('Agreed price')).toHaveLength(2);
    expect(page).toContain('<td class="number">10.00</td>');
  });

  it('leaves an older line unmarked, so its table of lines is the golden copy', async () => {
    const gold = await goldProduct();
    const list = (await app.post('/api/price-lists', { name: 'Older lines' })).json;
    await app.post(`/api/price-lists/${list.id}/prices`, { productId: gold.id, priceCents: 1250 });
    const order = await newOrder(app);
    await app.post(`/api/customers/${order.customerId}/price-list`, { priceListId: list.id });
    // Lines as written before migration 010: the agreed-price columns are left to their defaults.
    for (const quantity of [2, 1]) {
      await app.db.pool.query(
        `INSERT INTO order_lines (order_id, product_id, quantity, unit_price_cents, tax_rate)
         VALUES ($1, $2, $3, 1250, 2000)`,
        [order.id, gold.id, quantity],
      );
    }
    await app.post(`/api/orders/${order.id}/place`);

    const invoice = (await invoiceFor(order.id)).json;
    const page = (await app.get(`/invoices/${invoice.id}`)).text;
    expect(tableOfLines(page)).toBe(readFileSync(GOLDEN, 'utf8'));
    expect(page).not.toContain('Agreed price');
  });

  it('prints the label of an agreed line, and no label for an older line', async () => {
    const agreed = await newProduct(app, { code: 'PRN-1', priceCents: 1250 });
    const list = (await app.post('/api/price-lists', { name: 'Printed' })).json;
    await app.post(`/api/price-lists/${list.id}/prices`, { productId: agreed.id, priceCents: 1000 });
    const order = await newOrder(app);
    await app.post(`/api/customers/${order.customerId}/price-list`, { priceListId: list.id });
    await app.post(`/api/orders/${order.id}/lines`, { productId: agreed.id, quantity: 2 });
    await app.post(`/api/orders/${order.id}/place`);
    const invoice = (await invoiceFor(order.id)).json;
    const print = await app.get(`/invoices/${invoice.id}/print`);
    expect(print.status).toBe(200);
    expect(print.text).toContain('<td>PRN-1 Blue widget<br>Agreed price, normal price 12.50</td>');

    // An older line, as in the test above: no agreed-price facts, so no label on the printable invoice either.
    const gold = await goldProduct();
    const older = await newOrder(app);
    for (const quantity of [2, 1]) {
      await app.db.pool.query(
        `INSERT INTO order_lines (order_id, product_id, quantity, unit_price_cents, tax_rate)
         VALUES ($1, $2, $3, 1250, 2000)`,
        [older.id, gold.id, quantity],
      );
    }
    await app.post(`/api/orders/${older.id}/place`);
    const olderInvoice = (await invoiceFor(older.id)).json;
    const olderPrint = (await app.get(`/invoices/${olderInvoice.id}/print`)).text;
    expect(olderPrint).not.toContain('Agreed price');
    expect(olderPrint).toContain('<td>GOLD-1 Blue widget</td><td class="number">2</td><td class="number">12.50</td>');
  });
});

describe('the address on the invoice page', () => {
  /** What the invoice page shows under "Customer", for an invoice of a new customer. */
  const customerEntry = async (change: Partial<typeof CUSTOMER>) => {
    const customer = (await app.post('/api/customers', { ...CUSTOMER, ...change })).json;
    const order = (await app.post('/api/orders', { customerId: customer.id, note: '' })).json;
    await app.post(`/api/orders/${order.id}/lines`, { productId, quantity: 1 });
    await app.post(`/api/orders/${order.id}/place`);
    const invoice = (await invoiceFor(order.id)).json;
    const page = (await app.get(`/invoices/${invoice.id}`)).text;
    return /<dt>Customer<\/dt>\s*<dd>([\s\S]*?)<\/dd>/.exec(page)![1];
  };

  it('shows the name and each part of the address on its own line', async () => {
    expect(await customerEntry({ addressLine2: 'Unit 4' })).toBe(
      'Harbour Hardware<br>1 Quay Street<br>Unit 4<br>Portmouth PM1 2AB<br>UNITED KINGDOM',
    );
  });

  it('leaves no gap for an empty second address line', async () => {
    expect(await customerEntry({ addressLine2: '' })).toBe(
      'Harbour Hardware<br>1 Quay Street<br>Portmouth PM1 2AB<br>UNITED KINGDOM',
    );
  });

  it('leaves the country of the printed invoice as it is stored', async () => {
    const invoice = await newInvoice();
    const print = (await app.get(`/invoices/${invoice.id}/print`)).text;
    expect(print).toContain(CUSTOMER.country);
    expect(print).not.toContain(CUSTOMER.country.toUpperCase());
  });

  it('shows HTML characters in the name and the address as text', async () => {
    expect(await customerEntry({ name: 'Nuts & <Bolts>', addressLine1: '<b>1 "Quay"</b>' })).toBe(
      'Nuts &amp; &lt;Bolts&gt;<br>&lt;b&gt;1 &quot;Quay&quot;&lt;/b&gt;<br>Portmouth PM1 2AB<br>UNITED KINGDOM',
    );
  });
});
