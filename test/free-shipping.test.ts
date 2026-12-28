import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, placedOrder } from './helpers/orders.js';

let service: Running;
let app: TestApp;
beforeAll(async () => {
  service = await startInvoiceService();
  app = await startApp({ invoiceServiceUrl: service.url });
});
afterAll(async () => {
  await app.stop();
  await service.stop();
});

const TOTAL = /<dt>Total<\/dt>\s*<dd>([^<]*)<\/dd>/;
const SHIPPING = /<dt>Shipping<\/dt>\s*<dd>([^<]*)<\/dd>/;
const NET = /<dt>Net, with shipping<\/dt>\s*<dd>([^<]*)<\/dd>/;

/** The Shipping, Net and Total shown on the order page. */
async function summaryOf(orderId: number) {
  const page = (await app.get(`/orders/${orderId}`)).text;
  return { shipping: page.match(SHIPPING)![1], net: page.match(NET)![1], total: page.match(TOTAL)![1] };
}

/** The total each order shows in the Total column of the orders list. */
async function listedTotals(): Promise<Map<number, string>> {
  const text = (await app.get('/orders')).text;
  const rows = text.matchAll(/<td><a href="\/orders\/(\d+)">#\d+<\/a><\/td>\s*<td class="name">([^<]*)<\/td>[\s\S]*?<td class="number">([^<]*)<\/td>\s*<\/tr>/g);
  return new Map([...rows].map((row) => [Number(row[1]), row[3]!]));
}

/** The total of each order in the CSV export, as the text of its total field. */
async function csvTotals(): Promise<Map<number, string>> {
  const text = (await app.get('/api/orders.csv')).text;
  const [header, ...rows] = text.split('\r\n').filter(Boolean);
  const total = header!.split(',').indexOf('total');
  return new Map(rows.map((row) => [Number(row.split(',')[0]), row.split(',')[total]!]));
}

describe('free shipping on a draft', () => {
  it('drops the shipping and the total by 7.50 when the goods reach 100.00 net, and restores them when a line goes', async () => {
    const first = await newProduct(app, { priceCents: 5000, taxRate: 0, stock: 10 });
    const second = await newProduct(app, { priceCents: 5000, taxRate: 0, stock: 10 });
    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: first.id, quantity: 1 });
    expect(await summaryOf(order.id)).toEqual({ shipping: '7.50', net: '57.50', total: '57.50' });

    await app.post(`/api/orders/${order.id}/lines`, { productId: second.id, quantity: 1 });
    expect(await summaryOf(order.id)).toEqual({ shipping: '0.00', net: '100.00', total: '100.00' });

    // The application cannot remove a line, so the test removes the second line with SQL.
    await app.db.pool.query('DELETE FROM order_lines WHERE order_id = $1 AND product_id = $2', [order.id, second.id]);
    expect(await summaryOf(order.id)).toEqual({ shipping: '7.50', net: '57.50', total: '57.50' });
  });
});

describe('free shipping on an order without an invoice', () => {
  it('shows the shipping of the rule, and the list and the CSV show the same total as the order page', async () => {
    const free = await newProduct(app, { priceCents: 10000, taxRate: 0, stock: 10 });
    const charged = await newProduct(app, { priceCents: 9999, taxRate: 0, stock: 10 });
    const freeOrder = await placedOrder(app, free.id);
    const chargedOrder = await placedOrder(app, charged.id);

    expect(await summaryOf(freeOrder.id)).toEqual({ shipping: '0.00', net: '100.00', total: '100.00' });
    expect(await summaryOf(chargedOrder.id)).toEqual({ shipping: '7.50', net: '107.49', total: '107.49' });

    const listed = await listedTotals();
    const exported = await csvTotals();
    expect(listed.get(freeOrder.id)).toBe('100.00');
    expect(exported.get(freeOrder.id)).toBe('100.00');
    expect(listed.get(chargedOrder.id)).toBe('107.49');
    expect(exported.get(chargedOrder.id)).toBe('107.49');
  });
});

describe('free shipping on an invoice made before the change', () => {
  it('shows the 7.50 saved with the invoice everywhere, whatever the rule says now', async () => {
    // Goods of 100.00 net: the rule now gives free shipping, but the invoice was made with 7.50.
    const product = await newProduct(app, { priceCents: 10000, taxRate: 2000, stock: 10 });
    const order = await placedOrder(app, product.id);
    await app.db.pool.query(
      `INSERT INTO invoices (number, order_id, net_cents, tax_cents, total_cents, shipping_cents, issued_at)
       VALUES ('INV-2025-00001', $1, 10750, 2000, 12750, 750, now())`,
      [order.id],
    );
    const invoiceId = (await app.db.pool.query('SELECT id FROM invoices WHERE order_id = $1', [order.id])).rows[0].id;

    expect(await summaryOf(order.id)).toEqual({ shipping: '7.50', net: '107.50', total: '127.50' });
    expect((await listedTotals()).get(order.id)).toBe('127.50');
    expect((await csvTotals()).get(order.id)).toBe('127.50');

    const print = await app.get(`/invoices/${invoiceId}/print`);
    expect(print.status).toBe(200);
    expect(print.text).toContain('7.50');
    expect(print.text).toContain('127.50');
  });
});

describe('free shipping sort on an invoice made before the change', () => {
  it('sorts the invoiced order by the 7.50 saved with its invoice, not by the rule', async () => {
    // Both orders have goods of 100.00 net. Invoiced with 7.50, the first is 107.50; the second is 100.00 by the rule.
    // With the same total, the newer order would come first, so the order of the two shows which total is sorted.
    const product = await newProduct(app, { priceCents: 10000, taxRate: 0, stock: 10 });
    const invoiced = await placedOrder(app, product.id);
    await app.db.pool.query(
      `INSERT INTO invoices (number, order_id, net_cents, tax_cents, total_cents, shipping_cents, issued_at)
       VALUES ('INV-2025-00002', $1, 10750, 0, 10750, 750, now())`,
      [invoiced.id],
    );
    const free = await placedOrder(app, product.id);

    const text = (await app.get('/orders?sort=total')).text;
    const ids = [...text.matchAll(/<td><a href="\/orders\/(\d+)">#\d+<\/a><\/td>/g)].map((row) => Number(row[1]));
    expect(ids.indexOf(invoiced.id)).toBeLessThan(ids.indexOf(free.id));
    expect((await listedTotals()).get(invoiced.id)).toBe('107.50');
    expect((await listedTotals()).get(free.id)).toBe('100.00');
  });
});
