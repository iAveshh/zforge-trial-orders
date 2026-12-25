import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { send, setupWorld, stopWorld, type World } from './helpers/access.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

let stub: Running;
let app: TestApp;
beforeAll(async () => {
  stub = await startInvoiceService();
  app = await startApp({ invoiceServiceUrl: stub.url });
});
afterAll(async () => {
  await app.stop();
  await stub.stop();
});

/** The Invoice cell of the order's row in the list page; null when the row is not there. */
function invoiceCellOf(text: string, orderId: number): string | null {
  const row = new RegExp(
    `<td><a href="/orders/${orderId}">#${orderId}</a></td>\\s*<td class="name">[^<]*</td>\\s*(?:<td>[^<]*</td>\\s*){2}<td>([^<]*)</td>`,
  );
  return text.match(row)?.[1] ?? null;
}

/** The status shown on the invoice page. */
async function invoicePageStatus(invoiceId: number): Promise<string | null> {
  const page = (await app.get(`/invoices/${invoiceId}`)).text;
  return page.match(/<dt>Status<\/dt>\s*<dd>([^<]*)<\/dd>/)?.[1] ?? null;
}

describe('order list invoice state', () => {
  it('has an Invoice column right after Status (AC1)', async () => {
    const list = (await app.get('/orders')).text;
    expect(list).toMatch(/<th>Status<\/th>\s*<th>Invoice<\/th>/);
  });

  it('shows none for a draft and for a placed order with no invoice (AC2)', async () => {
    const product = await newProduct(app, { stock: 5 });
    const draft = await newOrder(app);
    const placed = await placedOrder(app, product.id);
    const list = (await app.get('/orders')).text;
    expect(invoiceCellOf(list, draft.id)).toBe('none');
    expect(invoiceCellOf(list, placed.id)).toBe('none');
  });

  it('shows open for an order whose invoice is not paid (AC3)', async () => {
    const product = await newProduct(app, { stock: 5 });
    const order = await placedOrder(app, product.id);
    expect((await app.post(`/api/orders/${order.id}/invoice`)).status).toBe(201);
    const list = (await app.get('/orders')).text;
    expect(invoiceCellOf(list, order.id)).toBe('open');
  });

  it('shows paid for an order whose invoice is paid (AC4)', async () => {
    const product = await newProduct(app, { stock: 5 });
    const order = await placedOrder(app, product.id);
    const invoice = (await app.post(`/api/orders/${order.id}/invoice`)).json;
    expect((await app.post(`/api/invoices/${invoice.id}/pay`, { cardToken: 'tok_ok' })).status).toBe(200);
    const list = (await app.get('/orders')).text;
    expect(invoiceCellOf(list, order.id)).toBe('paid');
  });

  it('shows each row its own state, one order per state', async () => {
    const product = await newProduct(app, { stock: 5 });
    const draft = await newOrder(app);
    const open = await placedOrder(app, product.id);
    await app.post(`/api/orders/${open.id}/invoice`);
    const paid = await placedOrder(app, product.id);
    const paidInvoice = (await app.post(`/api/orders/${paid.id}/invoice`)).json;
    await app.post(`/api/invoices/${paidInvoice.id}/pay`, { cardToken: 'tok_ok' });

    const list = (await app.get('/orders')).text;
    expect(invoiceCellOf(list, draft.id)).toBe('none');
    expect(invoiceCellOf(list, open.id)).toBe('open');
    expect(invoiceCellOf(list, paid.id)).toBe('paid');
  });

  it('shows the same state as the invoice page, and none for an order with no invoice (AC8)', async () => {
    const product = await newProduct(app, { stock: 5 });
    const order = await placedOrder(app, product.id);
    const invoice = (await app.post(`/api/orders/${order.id}/invoice`)).json;
    const list = (await app.get('/orders')).text;
    const cell = invoiceCellOf(list, order.id);
    expect(cell).toBe('open');
    expect(cell).toBe(await invoicePageStatus(invoice.id));

    const plain = await placedOrder(app, product.id);
    const later = (await app.get('/orders')).text;
    expect(invoiceCellOf(later, plain.id)).toBe('none');
  });

  it('does not change the list when an invoice is shipped with its order', async () => {
    const product = await newProduct(app, { stock: 5 });
    const order = await placedOrder(app, product.id);
    await app.post(`/api/orders/${order.id}/invoice`);
    expect((await app.post(`/api/orders/${order.id}/ship`, SHIPMENT)).status).toBe(200);
    const list = (await app.get('/orders')).text;
    expect(invoiceCellOf(list, order.id)).toBe('open');
  });
});

describe('order list invoice state for customers (AC9)', () => {
  let world: World;
  beforeAll(async () => {
    world = await setupWorld();
  });
  afterAll(async () => {
    await stopWorld(world);
  });

  it('shows the Invoice column to a customer, with the state of its own orders only', async () => {
    const { app: worldApp, a, b } = world;
    // Pay the first customer's invoiced order so that its row shows paid while the other stays open.
    const invoice = (await worldApp.db.pool.query('SELECT id FROM invoices WHERE order_id = $1', [a.invoiced])).rows[0];
    expect((await worldApp.post(`/api/invoices/${invoice.id}/pay`, { cardToken: 'tok_ok' })).status).toBe(200);

    const list = await send(worldApp, 'GET', '/orders', a.token);
    expect(list.status).toBe(200);
    expect(list.text).toMatch(/<th>Status<\/th>\s*<th>Invoice<\/th>/);
    expect(invoiceCellOf(list.text, a.invoiced)).toBe('paid');
    expect(invoiceCellOf(list.text, a.draft)).toBe('none');
    expect(invoiceCellOf(list.text, a.placed)).toBe('none');
    expect(list.text).not.toContain(`href="/orders/${b.invoiced}"`);
    expect(list.text).not.toContain(`href="/orders/${b.draft}"`);

    const other = await send(worldApp, 'GET', '/orders', b.token);
    expect(other.status).toBe(200);
    expect(invoiceCellOf(other.text, b.invoiced)).toBe('open');
    expect(other.text).not.toContain(`href="/orders/${a.invoiced}"`);
  });
});
