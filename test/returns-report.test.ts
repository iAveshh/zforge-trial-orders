import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildReturnsRows, returnsReport, type ReturnsEntry } from '../src/reports/store.js';
import { returnRefundCents } from '../src/returns/refund.js';
import { startApp, type TestApp } from './helpers/app.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, SHIPMENT } from './helpers/orders.js';
import { formatCents } from '../src/shared/text.js';

/** One returned line as the report query gives it; the fields not given take the values of the rounding cases. */
function entry(fields: Partial<ReturnsEntry> & Pick<ReturnsEntry, 'returnId' | 'orderLineId'>): ReturnsEntry {
  return {
    condition: 'unopened',
    productId: 1,
    code: 'A-1',
    name: 'Alpha',
    quantity: 1,
    unitPriceCents: 333,
    taxRate: 2000,
    ...fields,
  };
}

describe('returns report rows', () => {
  it('counts unopened and damaged pieces of a product separately, across returns', () => {
    const rows = buildReturnsRows([
      entry({ returnId: 1, orderLineId: 1, condition: 'unopened', quantity: 2 }),
      entry({ returnId: 2, orderLineId: 1, condition: 'damaged', quantity: 1 }),
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ productId: 1, code: 'A-1', unopened: 2, damaged: 1 });
  });

  it('leaves out a product that has no returned lines', () => {
    const rows = buildReturnsRows([entry({ returnId: 1, orderLineId: 1, productId: 2, code: 'B-1' })]);
    expect(rows.map((row) => row.productId)).toEqual([2]);
  });

  it('puts a larger total first, then equal totals in code order', () => {
    const rows = buildReturnsRows([
      entry({ returnId: 1, orderLineId: 1, productId: 1, code: 'B-EQUAL', quantity: 2 }),
      entry({ returnId: 1, orderLineId: 2, productId: 2, code: 'A-EQUAL', quantity: 2 }),
      entry({ returnId: 1, orderLineId: 3, productId: 3, code: 'Z-BIG', quantity: 3 }),
      entry({ returnId: 1, orderLineId: 4, productId: 4, code: 'A-SMALL', quantity: 1 }),
    ]);
    expect(rows.map((row) => row.code)).toEqual(['Z-BIG', 'A-EQUAL', 'B-EQUAL', 'A-SMALL']);
  });

  it('prices the second return after the first one, so the two refunds add up to 799, not 800', () => {
    const rows = buildReturnsRows([
      entry({ returnId: 1, orderLineId: 1 }),
      entry({ returnId: 2, orderLineId: 1 }),
    ]);
    expect(returnRefundCents([{ orderLineId: 1, unitPriceCents: 333, taxRate: 2000, before: 0, requested: 1 }])).toBe(400);
    expect(rows[0]!.refundCents).toBe(799);
  });

  it('gives the same refund for a line named twice in one return as for one entry of double quantity', () => {
    const twice = buildReturnsRows([
      entry({ returnId: 1, orderLineId: 1 }),
      entry({ returnId: 1, orderLineId: 1 }),
    ]);
    const once = buildReturnsRows([entry({ returnId: 1, orderLineId: 1, quantity: 2 })]);
    const sameEntries = returnRefundCents([
      { orderLineId: 1, unitPriceCents: 333, taxRate: 2000, before: 0, requested: 1 },
      { orderLineId: 1, unitPriceCents: 333, taxRate: 2000, before: 0, requested: 1 },
    ]);
    expect(twice[0]!.refundCents).toBe(799);
    expect(twice[0]!.refundCents).toBe(sameEntries);
    expect(twice[0]!.refundCents).toBe(once[0]!.refundCents);
  });

  it('sums the refunds of a product whose lines are in two returns to the returnRefundCents of each return', () => {
    const rows = buildReturnsRows([
      entry({ returnId: 1, orderLineId: 1, quantity: 1 }),
      entry({ returnId: 2, orderLineId: 2, quantity: 2 }),
    ]);
    const expected =
      returnRefundCents([{ orderLineId: 1, unitPriceCents: 333, taxRate: 2000, before: 0, requested: 1 }]) +
      returnRefundCents([{ orderLineId: 2, unitPriceCents: 333, taxRate: 2000, before: 0, requested: 2 }]);
    expect(rows[0]!.refundCents).toBe(expected);
  });

  it('does not depend on the order of the input entries', () => {
    const entries = [
      entry({ returnId: 2, orderLineId: 1, condition: 'damaged' }),
      entry({ returnId: 1, orderLineId: 1, condition: 'unopened' }),
    ];
    expect(buildReturnsRows(entries)).toEqual(buildReturnsRows([...entries].reverse()));
  });

  it('refuses a line whose entries disagree on price', () => {
    expect(() =>
      buildReturnsRows([entry({ returnId: 1, orderLineId: 1 }), entry({ returnId: 1, orderLineId: 1, unitPriceCents: 100 })]),
    ).toThrow();
  });
});

describe('returns report from the database', () => {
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

  it('gives the refunds of a product as the order returns answer them, before and after a refund (AC4)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 3]]);
    const lineId = order.lines[0].id;
    const first = await recordReturn(order.id, lineId, 1, 'unopened');
    await recordReturn(order.id, lineId, 2, 'damaged');
    await payInvoice(order.id);

    const listed = (await app.get(`/api/orders/${order.id}/returns`)).json.returns;
    expect(listed.map((item: { refundCents: number }) => item.refundCents)).toEqual([400, 799]);

    const rowOf = async () => (await returnsReport(app.db.pool)).find((row) => row.productId === product.id)!;
    const before = await rowOf();
    expect(before).toMatchObject({ unopened: 1, damaged: 2, refundCents: 1199 });

    expect((await app.post(`/api/returns/${first.id}/refund`)).status).toBe(200);
    const after = await rowOf();
    expect(after).toMatchObject({ unopened: 1, damaged: 2, refundCents: 1199 });
  });

  it('changes no return, product, stock or invoice rows when it is loaded (AC8)', async () => {
    const product = await newProduct(app, { priceCents: 333, taxRate: 2000, stock: 10 });
    const order = await shipped([[product.id, 2]]);
    await recordReturn(order.id, order.lines[0].id, 1, 'unopened');
    await payInvoice(order.id);

    const snapshot = async () => ({
      products: (await app.db.pool.query('SELECT * FROM products ORDER BY id')).rows,
      stock: (await app.db.pool.query('SELECT * FROM product_stock ORDER BY product_id, warehouse_id')).rows,
      returns: (
        await app.db.pool.query(
          'SELECT id, order_id, condition, refunded_at, refund_cents, refund_reference FROM returns ORDER BY id',
        )
      ).rows,
      returnLines: (await app.db.pool.query('SELECT * FROM return_lines ORDER BY id')).rows,
    });
    const before = await snapshot();
    await returnsReport(app.db.pool);
    expect(await snapshot()).toEqual(before);
  });
});

/** The text of each cell of the table's header row. */
function headerCells(page: string): string[] {
  const head = page.slice(page.indexOf('<thead>'), page.indexOf('</thead>'));
  return [...head.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]!);
}

/** The cells of each row of the table's body, as text. */
function bodyRows(page: string): string[][] {
  const body = page.slice(page.indexOf('<tbody>'), page.indexOf('</tbody>'));
  return [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) =>
    [...row[1]!.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]!),
  );
}

function product(code: string, name: string, priceCents: number, taxRate: number, stock: number) {
  return { code, name, priceCents, taxRate, stock, reorderLevel: 0, weightGrams: 0 };
}

describe('returns report page', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
    const apple = (await app.post('/api/products', product('RR-A', 'Apple', 333, 2000, 10))).json;
    const bolt = (await app.post('/api/products', product('RR-B', 'Bolt', 100, 0, 10))).json;
    await app.post('/api/products', product('RR-C', 'Cable', 100, 0, 10));

    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: apple.id, quantity: 3 });
    await app.post(`/api/orders/${order.id}/lines`, { productId: bolt.id, quantity: 2 });
    await app.post(`/api/orders/${order.id}/place`);
    const shipped = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect(shipped.status).toBe(200);
    const [appleLine, boltLine] = shipped.json.lines;

    const returns = [
      { condition: 'unopened', lines: [{ lineId: appleLine.id, quantity: 2 }] },
      { condition: 'damaged', lines: [{ lineId: appleLine.id, quantity: 1 }] },
      { condition: 'damaged', lines: [{ lineId: boltLine.id, quantity: 1 }] },
    ];
    for (const body of returns) {
      const response = await app.post(`/api/orders/${order.id}/returns`, body);
      expect(response.status).toBe(201);
    }
  });
  afterAll(() => app.stop());

  it('answers 200 with the title (AC1)', async () => {
    const response = await app.get('/reports/returns');
    expect(response.status).toBe(200);
    expect(response.text).toContain('<h1>Returns report</h1>');
  });

  it('has the headers Code, Name, Unopened, Damaged, Refunds', async () => {
    const page = (await app.get('/reports/returns')).text;
    expect(headerCells(page)).toEqual(['Code', 'Name', 'Unopened', 'Damaged', 'Refunds']);
  });

  it('lists the products with returns, most returned pieces first, and leaves out RR-C (AC1, AC2)', async () => {
    const page = (await app.get('/reports/returns')).text;
    expect(bodyRows(page)).toEqual([
      ['RR-A', 'Apple', '2', '1', formatCents(1199)],
      ['RR-B', 'Bolt', '0', '1', formatCents(100)],
    ]);
  });
});

describe('returns report navigation link', () => {
  it('links to the report from the navigation after the Stock report link on every page (AC7)', async () => {
    const app = await startApp();
    try {
      const link = /<a href="\/reports\/stock">Stock report<\/a>\s*<a href="\/reports\/returns">Returns report<\/a>/;
      expect((await app.get('/')).text).toMatch(link);
      expect((await app.get('/products')).text).toMatch(link);
      expect((await app.get('/no-such-page')).text).toMatch(link);
    } finally {
      await app.stop();
    }
  });
});

describe('returns report page with no returns', () => {
  it('has the headers and no body rows', async () => {
    const app = await startApp();
    try {
      const page = (await app.get('/reports/returns')).text;
      expect(page).toContain('<h1>Returns report</h1>');
      expect(headerCells(page)).toEqual(['Code', 'Name', 'Unopened', 'Damaged', 'Refunds']);
      expect(page.slice(page.indexOf('<tbody>'), page.indexOf('</tbody>'))).not.toContain('<tr>');
    } finally {
      await app.stop();
    }
  });
});
