import { describe, expect, it } from 'vitest';
import { startApp } from './helpers/app.js';
import { startFixedService } from './helpers/invoice-service.js';
import { newProduct, placedOrder } from './helpers/orders.js';

describe('a failing invoice service', () => {
  it.each([
    ['is down', undefined],
    ['answers with an error', [500, '{}'] as const],
    ['answers with something else', [200, 'hello'] as const],
    ['computes other totals', [200, '{"net_cents":1,"tax_cents":0,"total_cents":1,"html":""}'] as const],
  ])('gives 502 and saves nothing when it %s', async (_name, answer) => {
    const stub = await startFixedService(answer?.[0] ?? 200, answer?.[1] ?? '');
    if (!answer) await stub.stop();
    const app = await startApp({ invoiceServiceUrl: stub.url });
    try {
      const order = await placedOrder(app, (await newProduct(app)).id);
      expect((await app.post(`/api/orders/${order.id}/invoice`)).status).toBe(502);
      expect((await app.form(`/orders/${order.id}/invoice`)).status).toBe(502);
      const saved = await app.db.pool.query(
        'SELECT (SELECT count(*) FROM invoices) + (SELECT count(*) FROM invoice_counters) AS n',
      );
      expect(Number(saved.rows[0].n)).toBe(0);
    } finally {
      await app.stop();
      if (answer) await stub.stop();
    }
  });

  it('shows the amounts on the order page while the invoice service is down', async () => {
    const stub = await startFixedService(500, '{}');
    await stub.stop();
    const app = await startApp({ invoiceServiceUrl: stub.url });
    try {
      const order = await placedOrder(app, (await newProduct(app)).id);
      const page = await app.get(`/orders/${order.id}`);
      expect(page.status).toBe(200);
      expect(page.text).toContain('<dt>Net, with shipping</dt>');
      expect(page.text).toContain('<dt>Tax</dt>');
      expect(page.text).toContain('<dt>Total</dt>');
    } finally {
      await app.stop();
    }
  });
});
