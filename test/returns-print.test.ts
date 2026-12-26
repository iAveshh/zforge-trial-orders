import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creditNote } from '../src/returns/print.js';
import { getReturn } from '../src/returns/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { startFixedService, startRecordingService, startSilentService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, SHIPMENT } from './helpers/orders.js';

type Recording = Running & { requests: any[] };

let service: Recording;
let app: TestApp;
beforeAll(async () => {
  service = await startRecordingService();
  app = await startApp({ invoiceServiceUrl: service.url });
});
afterAll(async () => {
  await app.stop();
  await service.stop();
});

/** 643 cents at 20% tax: one piece is 643 plus 129 tax, which is 772. */
const PRICE = { priceCents: 643, taxRate: 2000 };

/** A shipped order of the target with the given lines, each `[productId, quantity]`; the ship answer. */
async function shipped(target: TestApp, lines: [number, number][]) {
  const order = await newOrder(target);
  for (const [productId, quantity] of lines) {
    await target.post(`/api/orders/${order.id}/lines`, { productId, quantity });
  }
  await target.post(`/api/orders/${order.id}/place`);
  const response = await target.post(`/api/orders/${order.id}/ship`, SHIPMENT);
  expect(response.status).toBe(200);
  return response.json;
}

/** A damaged return of the given order lines, each `[lineId, quantity]`; the answer of the POST. */
async function returned(target: TestApp, orderId: number, lines: [number, number][]) {
  const response = await target.post(`/api/orders/${orderId}/returns`, {
    condition: 'damaged',
    lines: lines.map(([lineId, quantity]) => ({ lineId, quantity })),
  });
  expect(response.status).toBe(201);
  return response.json;
}

/** The row of a returned line on the credit note: the description, then quantity, unit price, rate, tax, net. */
const row = (description: string, cells: string[]) =>
  `<tr><td>${description}</td>${cells.map((cell) => `<td class="number">${cell}</td>`).join('')}</tr>`;

/** The stock, products, returns and order statuses of the target, to compare before and after a print. */
async function snapshot(target: TestApp) {
  const db = target.db.pool;
  return {
    stock: (await db.query('SELECT product_id, warehouse_id, quantity FROM product_stock ORDER BY product_id, warehouse_id')).rows,
    products: (await db.query('SELECT id, stock FROM products ORDER BY id')).rows,
    returns: (await db.query('SELECT * FROM returns ORDER BY id')).rows,
    orders: (await db.query('SELECT id, status FROM orders ORDER BY id')).rows,
  };
}

describe('credit note page', () => {
  it('shows the title, the customer, each returned line with its tax, and the refund as the total (AC1)', async () => {
    const product = await newProduct(app, PRICE);
    const order = await shipped(app, [[product.id, 2]]);
    const ret = await returned(app, order.id, [[order.lines[0].id, 1]]);
    expect(ret.refundCents).toBe(772);

    const response = await app.get(`/returns/${ret.id}/print`);
    expect(response.status).toBe(200);
    expect(response.type).toContain('text/html');
    const page = response.text;
    expect(page).toContain('<title>Credit note</title>');
    expect(page).toContain('<h1>Credit note</h1>');
    expect(page).toContain('Harbour Hardware');
    expect(page).toContain('1 Quay Street');
    expect(page).toContain(row(`${product.code} ${product.name}`, ['1', '6.43', '20.00%', '1.29', '6.43']));
    expect(page).toContain('<th>Total</th><td class="number">7.72</td>');
    expect(page).not.toContain('Shipping');
  });

  it('sends the service a credit note: its title, no shipping, no number, and before on each line (AC4)', async () => {
    const product = await newProduct(app, PRICE);
    const order = await shipped(app, [[product.id, 2]]);
    await returned(app, order.id, [[order.lines[0].id, 1]]);
    const second = await returned(app, order.id, [[order.lines[0].id, 1]]);

    const seen = service.requests.length;
    expect((await app.get(`/returns/${second.id}/print`)).status).toBe(200);
    expect(service.requests.length).toBe(seen + 1);
    const sent = service.requests.at(-1);
    expect(sent).toMatchObject({ title: 'Credit note', show_shipping: false, shipping_cents: 0 });
    expect(sent.number).toBeUndefined();
    expect(sent.customer.at(-1)).toBe('United Kingdom');
    expect(sent.lines).toEqual([
      {
        description: `${product.code} ${product.name}`,
        quantity: 1,
        unit_price_cents: 643,
        tax_rate: 2000,
        agreed_price: false,
        normal_price_cents: null,
        before: 1,
      },
    ]);
  });

  it('prints each return of a line after the pieces before it, and the totals agree with the refunds (AC5)', async () => {
    const product = await newProduct(app, PRICE);
    const order = await shipped(app, [[product.id, 2]]);
    const lineId = order.lines[0].id;
    const first = await returned(app, order.id, [[lineId, 1]]);
    const second = await returned(app, order.id, [[lineId, 1]]);
    expect([first.refundCents, second.refundCents]).toEqual([772, 771]);

    const firstPage = (await app.get(`/returns/${first.id}/print`)).text;
    expect(firstPage).toContain('<th>Total</th><td class="number">7.72</td>');
    const secondPage = (await app.get(`/returns/${second.id}/print`)).text;
    expect(secondPage).toContain('<th>Total</th><td class="number">7.71</td>');
    expect(secondPage).toContain(row(`${product.code} ${product.name}`, ['1', '6.43', '20.00%', '1.28', '6.43']));
  });

  it('prints one row for a line named twice, with the pieces added, and the total of the refund (AC6)', async () => {
    const product = await newProduct(app, PRICE);
    const order = await shipped(app, [[product.id, 3]]);
    const lineId = order.lines[0].id;
    const ret = await returned(app, order.id, [
      [lineId, 1],
      [lineId, 2],
    ]);
    // Three pieces: net 1929, tax 386 (385.8 rounded), refund 2315.
    expect(ret.refundCents).toBe(2315);

    const description = `${product.code} ${product.name}`;
    const page = (await app.get(`/returns/${ret.id}/print`)).text;
    expect(page).toContain(row(description, ['3', '6.43', '20.00%', '3.86', '19.29']));
    expect(page).toContain('<th>Total</th><td class="number">23.15</td>');
    expect(page.split(description).length - 1).toBe(1);
    expect(service.requests.at(-1).lines).toHaveLength(1);
    expect(service.requests.at(-1).lines[0].quantity).toBe(3);
  });

  it('prints a return that is not refunded, with no invoice yet (AC14)', async () => {
    const product = await newProduct(app, PRICE);
    const order = await shipped(app, [[product.id, 1]]);
    const ret = await returned(app, order.id, [[order.lines[0].id, 1]]);
    expect(ret.refundedAt).toBeNull();
    expect((await app.get(`/returns/${ret.id}/print`)).status).toBe(200);
  });

  it('changes no stock, refund or order status when it prints (AC13)', async () => {
    const product = await newProduct(app, { ...PRICE, stock: 10 });
    const order = await shipped(app, [[product.id, 2]]);
    const ret = await returned(app, order.id, [[order.lines[0].id, 1]]);
    const before = await snapshot(app);
    expect((await app.get(`/returns/${ret.id}/print`)).status).toBe(200);
    expect(await snapshot(app)).toEqual(before);
  });

  it('answers 404 for an unknown or a malformed return, and getReturn throws not_found (AC9)', async () => {
    for (const path of ['/returns/999999/print', '/returns/abc/print']) {
      const response = await app.get(path);
      expect(response.status).toBe(404);
      expect(response.type).toContain('text/html');
      expect(response.text).toContain('Not found');
      expect(response.text).toContain('data-code="not_found"');
    }
    await expect(getReturn(app.db.pool, 999999)).rejects.toMatchObject({ status: 404, code: 'not_found' });
    await expect(getReturn(app.db.pool, Number('abc'))).rejects.toMatchObject({ status: 404, code: 'not_found' });
  });
});

describe('invoice service disagrees or does not answer', () => {
  /** An app whose invoice service is at `url`, with one shipped order and one return of it. */
  async function scenario(url: string) {
    const target = await startApp({ invoiceServiceUrl: url });
    const product = await newProduct(target, PRICE);
    const order = await shipped(target, [[product.id, 2]]);
    const ret = await returned(target, order.id, [[order.lines[0].id, 1]]);
    return { target, ret };
  }

  it('answers 502 with the message and no credit note when its totals differ (AC7)', async () => {
    const other = await startFixedService(
      200,
      JSON.stringify({ net_cents: 643, tax_cents: 100, total_cents: 743, html: '<html>other</html>' }),
    );
    const { target, ret } = await scenario(other.url);
    try {
      const response = await target.get(`/returns/${ret.id}/print`);
      expect(response.status).toBe(502);
      expect(response.type).toContain('text/html');
      expect(response.text).toContain('The invoice service computed other totals, so nothing was saved');
      expect(response.text).toContain('data-code="totals_differ"');
      expect(response.text).not.toContain('<html>other</html>');
      expect(response.text).not.toContain('<title>Credit note</title>');
      await expect(creditNote(target.db.pool, other.url, ret.id)).rejects.toMatchObject({
        status: 502,
        code: 'totals_differ',
      });
    } finally {
      await target.stop();
      await other.stop();
    }
  });

  it.each([
    ['the net', { net_cents: 644, tax_cents: 129, total_cents: 772 }],
    ['the tax', { net_cents: 643, tax_cents: 130, total_cents: 772 }],
    ['the total', { net_cents: 643, tax_cents: 129, total_cents: 773 }],
  ])('refuses an answer whose %s alone differs (AC7)', async (_name, totals) => {
    const other = await startFixedService(200, JSON.stringify({ ...totals, html: '<p>x</p>' }));
    const { target, ret } = await scenario(other.url);
    try {
      await expect(creditNote(target.db.pool, other.url, ret.id)).rejects.toMatchObject({
        status: 502,
        code: 'totals_differ',
      });
    } finally {
      await target.stop();
      await other.stop();
    }
  });

  /** The page is refused with the "did not answer" message, and the direct call throws the unavailable code. */
  async function expectUnavailable(url: string) {
    const { target, ret } = await scenario(url);
    try {
      const response = await target.get(`/returns/${ret.id}/print`);
      expect(response.status).toBe(502);
      expect(response.type).toContain('text/html');
      expect(response.text).toContain('The invoice service did not answer');
      expect(response.text).toContain('data-code="invoice_service_unavailable"');
      expect(response.text).not.toContain('<title>Credit note</title>');
      await expect(creditNote(target.db.pool, url, ret.id)).rejects.toMatchObject({
        status: 502,
        code: 'invoice_service_unavailable',
      });
    } finally {
      await target.stop();
    }
  }

  it('answers 502 "did not answer" for an error status (AC8)', async () => {
    const failing = await startFixedService(500, '{}');
    try {
      await expectUnavailable(failing.url);
    } finally {
      await failing.stop();
    }
  });

  it('answers 502 "did not answer" for a bad answer (AC8)', async () => {
    const bad = await startFixedService(200, '{"status":"no"}');
    try {
      await expectUnavailable(bad.url);
    } finally {
      await bad.stop();
    }
  });

  it('answers 502 "did not answer" when the service is down (AC8)', async () => {
    const gone = await startFixedService(200, '{}');
    const url = gone.url;
    await gone.stop();
    await expectUnavailable(url);
  });

  it('answers 502 "did not answer" when the service never answers (AC8)', async () => {
    const silent = await startSilentService();
    try {
      await expectUnavailable(silent.url);
    } finally {
      await silent.stop();
    }
  }, 30_000);
});
