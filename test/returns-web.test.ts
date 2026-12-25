import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listReturns } from '../src/returns/store.js';
import { startApp, type TestApp } from './helpers/app.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, SHIPMENT, stockOf } from './helpers/orders.js';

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

/** An order with the given lines, each `[productId, quantity]`, not yet placed. */
async function draftOrder(lines: [number, number][]) {
  const order = await newOrder(app);
  for (const [productId, quantity] of lines) {
    await app.post(`/api/orders/${order.id}/lines`, { productId, quantity });
  }
  return order;
}

/** A shipped order with the given lines; the answer of the ship call. */
async function shipped(lines: [number, number][]) {
  const order = await draftOrder(lines);
  await app.post(`/api/orders/${order.id}/place`);
  const response = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
  expect(response.status).toBe(200);
  return response.json;
}

/** The return form of an order, posted as the browser sends it; the line fields are given by line id. */
async function postReturn(orderId: number, fields: Record<string, string>, headers: Record<string, string> = {}) {
  return app.form(`/orders/${orderId}/returns`, fields, headers);
}

describe('record a return from the order page', () => {
  it('records the return, redirects to the order, and the page lists it (AC2)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;

    const response = await postReturn(order.id, { state: 'unopened', [`line_${lineId}`]: '1' });
    expect(response.status).toBe(303);
    expect(response.location).toBe(`/orders/${order.id}`);

    const returns = await listReturns(app.db.pool, order.id);
    expect(returns).toHaveLength(1);
    expect(returns[0]).toMatchObject({ condition: 'unopened', refundCents: 400, refundedAt: null });

    const page = await app.get(`/orders/${order.id}`);
    expect(page.text).toContain(`${product.code}: 1`);
    expect(page.text).toContain('unopened');
    expect(page.text).toContain('4.00');
    expect(page.text).toMatch(/<td>\d{4}-\d{2}-\d{2}<\/td>/);
  });

  it('refuses text and fractions with 400 and saves nothing (AC4, AC9)', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;

    for (const value of ['1.5', 'abc']) {
      const response = await postReturn(order.id, { state: 'damaged', [`line_${lineId}`]: value });
      expect(response.status).toBe(400);
      expect(response.text).toContain('Quantity must be a whole number');
    }
    expect(await listReturns(app.db.pool, order.id)).toEqual([]);
  });

  it('refuses a negative quantity with 409 and saves nothing (AC9)', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;

    const response = await postReturn(order.id, { state: 'unopened', [`line_${lineId}`]: '-1' });
    expect(response.status).toBe(409);
    expect(response.text).toContain('must be a whole number above zero');
    expect(await listReturns(app.db.pool, order.id)).toEqual([]);
  });

  it('refuses more pieces than were shipped with 409 and saves nothing (AC4)', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 1]]);
    const lineId = order.lines[0].id;

    const response = await postReturn(order.id, { state: 'unopened', [`line_${lineId}`]: '2' });
    expect(response.status).toBe(409);
    expect(response.text).toContain('more pieces than were shipped');
    expect(await listReturns(app.db.pool, order.id)).toEqual([]);
  });

  it('leaves out a line with a typed 0 or an empty field (AC9)', async () => {
    const first = await newProduct(app, { stock: 10 });
    const second = await newProduct(app, { stock: 10 });
    const order = await shipped([
      [first.id, 2],
      [second.id, 2],
    ]);
    const [firstLine, secondLine] = order.lines;

    const typedZero = await postReturn(order.id, {
      state: 'damaged',
      [`line_${firstLine.id}`]: '1',
      [`line_${secondLine.id}`]: '0',
    });
    expect(typedZero.status).toBe(303);
    const emptyField = await postReturn(order.id, {
      state: 'damaged',
      [`line_${firstLine.id}`]: '1',
      [`line_${secondLine.id}`]: '',
    });
    expect(emptyField.status).toBe(303);

    const returns = await listReturns(app.db.pool, order.id);
    expect(returns.map((ret) => ret.lines)).toEqual([
      [{ lineId: firstLine.id, quantity: 1 }],
      [{ lineId: firstLine.id, quantity: 1 }],
    ]);
  });

  it('leaves out a line typed as any spelling of zero, such as 00 or -0 (AC9)', async () => {
    const first = await newProduct(app, { stock: 10 });
    const second = await newProduct(app, { stock: 10 });
    const order = await shipped([
      [first.id, 2],
      [second.id, 2],
    ]);
    const [firstLine, secondLine] = order.lines;

    for (const zero of ['00', '-0']) {
      const response = await postReturn(order.id, {
        state: 'damaged',
        [`line_${firstLine.id}`]: '1',
        [`line_${secondLine.id}`]: zero,
      });
      expect(response.status).toBe(303);
    }

    const returns = await listReturns(app.db.pool, order.id);
    expect(returns.map((ret) => ret.lines)).toEqual([
      [{ lineId: firstLine.id, quantity: 1 }],
      [{ lineId: firstLine.id, quantity: 1 }],
    ]);
  });

  it('refuses a foreign Origin with 403 and saves nothing', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 1]]);
    const lineId = order.lines[0].id;

    const response = await postReturn(
      order.id,
      { state: 'unopened', [`line_${lineId}`]: '1' },
      { origin: 'https://evil.example' },
    );
    expect(response.status).toBe(403);
    expect(response.text).toContain('The request came from another site');
    expect(await listReturns(app.db.pool, order.id)).toEqual([]);
  });

  it('accepts a POST with no Origin header, like the other order forms', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 1]]);
    const lineId = order.lines[0].id;

    const response = await fetch(`${app.base}/orders/${order.id}/returns`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: `session=${app.session}` },
      body: new URLSearchParams({ state: 'unopened', [`line_${lineId}`]: '1' }),
      redirect: 'manual',
    });
    expect(response.status).toBe(303);
    expect(await listReturns(app.db.pool, order.id)).toHaveLength(1);
  });
});

/** Makes the invoice of the order and pays it with a token that succeeds. */
async function payInvoice(orderId: number) {
  const invoice = (await app.post(`/api/orders/${orderId}/invoice`)).json;
  const paid = await app.post(`/api/invoices/${invoice.id}/pay`, { cardToken: 'tok_ok' });
  expect(paid.status).toBe(200);
}

/** A return of one piece, unopened, of the first line of the order; the answer of the API call. */
async function recordOneReturn(orderId: number, lineId: number) {
  const response = await app.post(`/api/orders/${orderId}/returns`, {
    condition: 'unopened',
    lines: [{ lineId, quantity: 1 }],
  });
  expect(response.status).toBe(201);
  return response.json;
}

describe('pay back a return from the order page', () => {
  it('pays back a paid return, redirects to the order, and the page shows the refund time with no button', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const ret = await recordOneReturn(order.id, order.lines[0].id);
    await payInvoice(order.id);

    const response = await app.form(`/returns/${ret.id}/refund`);
    expect(response.status).toBe(303);
    expect(response.location).toBe(`/orders/${order.id}`);

    const page = await app.get(`/orders/${order.id}`);
    expect(page.text).toMatch(/<td>\s*\d{4}-\d{2}-\d{2}T[\d:.]+Z\s*<\/td>/);
    expect(page.text).not.toContain('Pay back');
    const [stored] = await listReturns(app.db.pool, order.id);
    expect(stored!.refundedAt).not.toBeNull();
  });

  it('refuses a second payment with 409 and changes nothing', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const ret = await recordOneReturn(order.id, order.lines[0].id);
    await payInvoice(order.id);
    await app.form(`/returns/${ret.id}/refund`);
    const [before] = await listReturns(app.db.pool, order.id);

    const response = await app.form(`/returns/${ret.id}/refund`);
    expect(response.status).toBe(409);
    expect(response.text).toContain('The return is already refunded');
    const [after] = await listReturns(app.db.pool, order.id);
    expect(after).toEqual(before);
  });

  it('refuses a return whose invoice is not paid with 409 and changes nothing', async () => {
    const product = await newProduct(app, { stock: 10 });
    const order = await shipped([[product.id, 1]]);
    const ret = await recordOneReturn(order.id, order.lines[0].id);
    await app.post(`/api/orders/${order.id}/invoice`);

    const response = await app.form(`/returns/${ret.id}/refund`);
    expect(response.status).toBe(409);
    expect(response.text).toContain('The invoice of the order is not paid');
    const [stored] = await listReturns(app.db.pool, order.id);
    expect(stored!.refundedAt).toBeNull();
  });

  it('answers 404 for a malformed return id', async () => {
    for (const path of ['/returns/abc/refund', '/returns/0/refund']) {
      const response = await app.form(path);
      expect(response.status).toBe(404);
    }
  });

  it('refuses a foreign Origin with 403 and changes nothing', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const ret = await recordOneReturn(order.id, order.lines[0].id);
    await payInvoice(order.id);

    const response = await app.form(`/returns/${ret.id}/refund`, {}, { origin: 'https://evil.example' });
    expect(response.status).toBe(403);
    expect(response.text).toContain('The request came from another site');
    const [stored] = await listReturns(app.db.pool, order.id);
    expect(stored!.refundedAt).toBeNull();
  });
});

describe('a return from the page matches the API', () => {
  it('changes stock by the same amounts and refunds the same as the same return through the API', async () => {
    const first = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const second = await newProduct(app, { priceCents: 150, taxRate: 1000, stock: 10 });
    const pageOrder = await shipped([
      [first.id, 3],
      [second.id, 2],
    ]);
    const apiOrder = await shipped([
      [first.id, 3],
      [second.id, 2],
    ]);
    const [firstLine, secondLine] = pageOrder.lines;
    const [apiFirstLine, apiSecondLine] = apiOrder.lines;

    const firstBefore = await stockOf(app, first.id);
    const secondBefore = await stockOf(app, second.id);
    const page = await postReturn(pageOrder.id, {
      state: 'unopened',
      [`line_${firstLine.id}`]: '1',
      [`line_${secondLine.id}`]: '2',
    });
    expect(page.status).toBe(303);
    const firstAfterPage = await stockOf(app, first.id);
    const secondAfterPage = await stockOf(app, second.id);

    const api = await app.post(`/api/orders/${apiOrder.id}/returns`, {
      condition: 'unopened',
      lines: [
        { lineId: apiFirstLine.id, quantity: 1 },
        { lineId: apiSecondLine.id, quantity: 2 },
      ],
    });
    expect(api.status).toBe(201);
    const firstAfterApi = await stockOf(app, first.id);
    const secondAfterApi = await stockOf(app, second.id);

    expect(firstAfterPage - firstBefore).toBe(1);
    expect(secondAfterPage - secondBefore).toBe(2);
    expect(firstAfterApi - firstAfterPage).toBe(1);
    expect(secondAfterApi - secondAfterPage).toBe(2);

    const [pageReturn] = await listReturns(app.db.pool, pageOrder.id);
    expect(pageReturn!.refundCents).toBe(api.json.refundCents);
  });

  it('changes no stock for a damaged return from the page', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 2]]);
    const before = await stockOf(app, product.id);

    const response = await postReturn(order.id, { state: 'damaged', [`line_${order.lines[0].id}`]: '1' });
    expect(response.status).toBe(303);
    expect(await stockOf(app, product.id)).toBe(before);
  });
});

describe('order page returns section', () => {
  it('shows the return form and the empty list on a shipped order (AC1, AC2)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;

    const page = await app.get(`/orders/${order.id}`);
    expect(page.status).toBe(200);
    expect(page.text).toContain('<h2>Returns</h2>');
    expect(page.text).toContain('No returns');
    expect(page.text).toContain(`action="/orders/${order.id}/returns"`);
    expect(page.text).toContain('<select name="state">');
    expect(page.text).toContain(`name="line_${lineId}"`);
  });

  it('shows no returns section on a placed or draft order (AC6)', async () => {
    const product = await newProduct(app, { stock: 10 });
    const draft = await draftOrder([[product.id, 1]]);
    const placed = await draftOrder([[product.id, 1]]);
    await app.post(`/api/orders/${placed.id}/place`);

    for (const order of [draft, placed]) {
      const page = await app.get(`/orders/${order.id}`);
      expect(page.status).toBe(200);
      expect(page.text).not.toContain('<h2>Returns</h2>');
      expect(page.text).not.toContain(`action="/orders/${order.id}/returns"`);
    }
  });
});
