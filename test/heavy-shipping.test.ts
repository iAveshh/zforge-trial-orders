import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { invoiceShippingCents } from '../src/invoices/store.js';
import { listInvoiceTotalsOf } from '../src/orders/store.js';
import { startApp, type TestApp } from './helpers/app.js';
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
