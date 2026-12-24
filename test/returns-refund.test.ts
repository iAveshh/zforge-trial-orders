import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { refundReturn } from '../src/returns/store.js';
import { refund } from '../src/payments/provider.js';
import { startApp, type TestApp } from './helpers/app.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, SHIPMENT } from './helpers/orders.js';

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

/** A shipped order with the given lines, each `[productId, quantity]`; the answer of the ship call. */
async function shipped(lines: [number, number][]) {
  const order = await newOrder(app);
  for (const [productId, quantity] of lines) {
    await app.post(`/api/orders/${order.id}/lines`, { productId, quantity });
  }
  await app.post(`/api/orders/${order.id}/place`);
  const response = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
  expect(response.status).toBe(200);
  return response.json;
}

/** Makes the invoice of the order and pays it with a token that succeeds. */
async function payInvoice(orderId: number) {
  const invoice = (await app.post(`/api/orders/${orderId}/invoice`)).json;
  const paid = await app.post(`/api/invoices/${invoice.id}/pay`, { cardToken: 'tok_ok' });
  expect(paid.status).toBe(200);
}

async function recordReturn(orderId: number, lineId: number, quantity: number, condition = 'damaged') {
  const response = await app.post(`/api/orders/${orderId}/returns`, { condition, lines: [{ lineId, quantity }] });
  expect(response.status).toBe(201);
  return response.json;
}

async function storedRefund(returnId: number) {
  const result = await app.db.pool.query(
    'SELECT refunded_at, refund_cents, refund_reference FROM returns WHERE id = $1',
    [returnId],
  );
  return result.rows[0];
}

describe('refund stand-in', () => {
  it('succeeds with a reference, and gives each refund its own reference', async () => {
    const first = await refund(799);
    const second = await refund(799);
    expect(first).toEqual({ status: 'succeeded', reference: expect.stringMatching(/^ref_/) });
    expect(second.status).toBe('succeeded');
    expect(second.reference).not.toBe(first.reference);
  });
});

describe('refund call', () => {
  it('answers 200 with the return and its refundedAt set (AC1)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const ret = await recordReturn(order.id, order.lines[0].id, 1);
    await payInvoice(order.id);

    const response = await app.post(`/api/returns/${ret.id}/refund`);
    expect(response.status).toBe(200);
    expect(response.json).toEqual({
      id: ret.id,
      orderId: order.id,
      condition: 'damaged',
      lines: [{ lineId: order.lines[0].id, quantity: 1 }],
      refundCents: 400,
      refundedAt: expect.any(String),
    });
    expect(Number.isNaN(Date.parse(response.json.refundedAt))).toBe(false);
  });

  it('answers 404 not_found for an unknown return and for a malformed id (AC5)', async () => {
    for (const path of ['/api/returns/999999/refund', '/api/returns/abc/refund']) {
      const response = await app.post(path);
      expect(response.status).toBe(404);
      expect(response.json.error.code).toBe('not_found');
    }
  });

  it('answers 409 already_refunded to a second call, and the GET shows the refund (AC3, AC7)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;
    await recordReturn(order.id, lineId, 1);
    const ret = await recordReturn(order.id, lineId, 2);
    await payInvoice(order.id);

    const first = await app.post(`/api/returns/${ret.id}/refund`);
    expect(first.status).toBe(200);
    const again = await app.post(`/api/returns/${ret.id}/refund`);
    expect(again.status).toBe(409);
    expect(again.json.error.code).toBe('already_refunded');

    const list = (await app.get(`/api/orders/${order.id}/returns`)).json.returns;
    expect(list[1]).toEqual(first.json);
    expect(list.map((item: { refundCents: number }) => item.refundCents)).toEqual([400, 799]);
    expect(list[0].refundedAt).toBeNull();
  });
});

describe('refund store', () => {
  it('refuses a return whose invoice is open or missing, and saves nothing (AC2)', async () => {
    const product = await newProduct(app, { stock: 10 });
    const open = await shipped([[product.id, 1]]);
    const openReturn = await recordReturn(open.id, open.lines[0].id, 1);
    await app.post(`/api/orders/${open.id}/invoice`);

    const missing = await shipped([[product.id, 1]]);
    const missingReturn = await recordReturn(missing.id, missing.lines[0].id, 1);

    for (const id of [openReturn.id, missingReturn.id]) {
      await expect(refundReturn(app.db.pool, id)).rejects.toMatchObject({ status: 409, code: 'not_paid' });
      expect((await storedRefund(id)).refunded_at).toBeNull();
    }
  });

  it('refunds a paid return once; a second call is refused and changes nothing (AC1, AC3)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const ret = await recordReturn(order.id, order.lines[0].id, 1);
    await payInvoice(order.id);

    const first = await refundReturn(app.db.pool, ret.id);
    expect(first).toMatchObject({ id: ret.id, refundCents: 400, refundedAt: expect.any(String) });
    const stored = await storedRefund(ret.id);
    expect(stored.refund_cents).toBe(400);
    expect(stored.refund_reference).toMatch(/^ref_/);

    await expect(refundReturn(app.db.pool, ret.id)).rejects.toMatchObject({ status: 409, code: 'already_refunded' });
    expect(await storedRefund(ret.id)).toEqual(stored);
  });

  it('answers 404 not_found for an unknown return, and the message names the return (AC5)', async () => {
    await expect(refundReturn(app.db.pool, 999999)).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
      message: expect.stringContaining('Return'),
    });
  });

  describe('the provider seam', () => {
    /** A provider double that answers with `status` and records each amount it is asked to refund. */
    function double(status: 'succeeded' | 'declined' | 'error') {
      const amounts: number[] = [];
      const fn = async (amountCents: number) => {
        amounts.push(amountCents);
        return { status, reference: 'ref_double' };
      };
      return { fn, amounts };
    }

    async function paidReturn() {
      const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
      const order = await shipped([[product.id, 3]]);
      const ret = await recordReturn(order.id, order.lines[0].id, 1);
      await payInvoice(order.id);
      return ret;
    }

    it('answers 409 refund_declined and saves nothing (AC6)', async () => {
      const ret = await paidReturn();
      const provider = double('declined');
      await expect(refundReturn(app.db.pool, ret.id, provider.fn)).rejects.toMatchObject({
        status: 409,
        code: 'refund_declined',
      });
      expect((await storedRefund(ret.id)).refunded_at).toBeNull();
    });

    it('answers 502 refund_failed and saves nothing (AC6)', async () => {
      const ret = await paidReturn();
      const provider = double('error');
      await expect(refundReturn(app.db.pool, ret.id, provider.fn)).rejects.toMatchObject({
        status: 502,
        code: 'refund_failed',
      });
      expect((await storedRefund(ret.id)).refunded_at).toBeNull();
    });

    it('refunds once when two calls for one return run at the same time (AC8)', async () => {
      const ret = await paidReturn();
      const provider = double('succeeded');
      const results = await Promise.allSettled([
        refundReturn(app.db.pool, ret.id, provider.fn),
        refundReturn(app.db.pool, ret.id, provider.fn),
      ]);
      const fulfilled = results.filter((result) => result.status === 'fulfilled');
      const rejected = results.filter((result) => result.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect((fulfilled[0] as PromiseFulfilledResult<{ refundedAt: string | null }>).value.refundedAt).toEqual(
        expect.any(String),
      );
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({ status: 409, code: 'already_refunded' });
      expect(provider.amounts).toEqual([400]);
    });

    it("calls the provider once with the return's refundCents (AC4)", async () => {
      const ret = await paidReturn();
      const provider = double('succeeded');
      const refunded = await refundReturn(app.db.pool, ret.id, provider.fn);
      expect(provider.amounts).toEqual([400]);
      expect(refunded.refundCents).toBe(400);
      expect((await storedRefund(ret.id)).refund_cents).toBe(400);
    });
  });

  it('stores the amount the GET answer shows for a partial return after an earlier one (AC7)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;
    await recordReturn(order.id, lineId, 1);
    const second = await recordReturn(order.id, lineId, 2);
    await payInvoice(order.id);

    const refunded = await refundReturn(app.db.pool, second.id);
    expect(refunded.refundCents).toBe(799); // 1199 - 400, as the GET answer gives it
    expect((await storedRefund(second.id)).refund_cents).toBe(799);

    const list = (await app.get(`/api/orders/${order.id}/returns`)).json.returns;
    expect(list.map((item: { refundCents: number }) => item.refundCents)).toEqual([400, 799]);
    expect(list[1]).toMatchObject({ id: second.id, refundCents: 799, refundedAt: refunded.refundedAt });
  });
});
