import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ordersCsv } from '../src/orders/csv.js';
import { getOrder, listOrderExport, type OrderExportRow } from '../src/orders/store.js';
import { orderTotals } from '../src/pricing/totals.js';
import { formatCents } from '../src/shared/text.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

/** Splits a CSV text (RFC 4180) back into rows of fields; a CRLF inside quotes stays in the field. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\r' && text[index + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      index += 1;
    } else {
      field += char;
    }
  }
  return rows;
}

/** An export row in the shape listOrderExport returns; only the customer name varies in these tests. */
function exportRow(customerName: string): OrderExportRow {
  return {
    id: 7,
    customerId: 1,
    customerName,
    status: 'draft',
    createdAt: new Date('2026-01-02T10:00:00Z'),
    placedAt: null,
    deliveryDate: null,
    note: '',
    warehouseId: null,
    warehouseName: null,
    totalCents: 750,
    pieces: 2,
  } as OrderExportRow;
}

describe('csv', () => {
  const HEADER = 'order,customer,status,created,delivery,total,pieces\r\n';
  const VECTORS: [string, string][] = [
    ['Harbour Hardware', 'Harbour Hardware'],
    ['', ''],
    ['=SUM(A1)', '=SUM(A1)'],
    ['Smith, J', '"Smith, J"'],
    ['say "hi"', '"say ""hi"""'],
    ['a\nb', '"a\nb"'],
    ['a\rb', '"a\rb"'],
    [' leading space', ' leading space'],
    ['trailing space ', 'trailing space '],
  ];

  it('writes each vector as one field, quoted only where it must be', () => {
    for (const [value, field] of VECTORS) {
      expect(ordersCsv([exportRow(value)]).slice(HEADER.length)).toBe(`7,${field},draft,2026-01-02,,7.50,2\r\n`);
    }
  });

  it('ends each row with CRLF', () => {
    expect(ordersCsv([exportRow('a'), exportRow('b,c')]).endsWith('"b,c",draft,2026-01-02,,7.50,2\r\n')).toBe(true);
  });

  it('parses back the tricky values', () => {
    const values = VECTORS.map(([value]) => value);
    const rows = parseCsv(ordersCsv(values.map(exportRow))).slice(1);
    expect(rows.map((row) => row[1])).toEqual(values);
  });

  it('formats an order with no lines as 7.50', () => {
    expect(formatCents(750)).toBe('7.50');
  });
});

describe('API documentation', () => {
  it('documents the CSV export in the Orders section', async () => {
    const docs = await readFile(new URL('../docs/api.md', import.meta.url), 'utf8');
    const start = docs.indexOf('## Orders');
    const section = docs.slice(start, docs.indexOf('## Invoices'));
    expect(start).toBeGreaterThanOrEqual(0);
    expect(section).toContain('GET /api/orders.csv');
    expect(section).toContain('order,customer,status,created,delivery,total,pieces');
    expect(section).toContain('filename');
  });

  it('documents the discount code in the Orders section', async () => {
    const docs = await readFile(new URL('../docs/api.md', import.meta.url), 'utf8');
    const start = docs.indexOf('## Orders');
    const section = docs.slice(start, docs.indexOf('## Invoices'));
    const row = section.split('\n').find((line) => line.startsWith('| `POST /api/orders` |'));
    expect(row).toContain('discountCode');
    expect(section).toContain('at most 20 characters');
    expect(section).toContain('discountCode');
  });
});

describe('order export rows', () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
  });
  afterAll(() => app.stop());

  it('is empty for an empty database', async () => {
    expect(await listOrderExport(app.db.pool)).toEqual([]);
  });

  it('has one row per order, newest first, with the totals', async () => {
    const product = await newProduct(app, { priceCents: 1000, taxRate: 2000, stock: 10 });
    const other = await newProduct(app, { priceCents: 250, taxRate: 1000, stock: 10 });
    const draft = await newOrder(app);
    const placed = await placedOrder(app, product.id);
    const shipped = await newOrder(app);
    await app.post(`/api/orders/${shipped.id}/lines`, { productId: product.id, quantity: 1 });
    await app.post(`/api/orders/${shipped.id}/lines`, { productId: other.id, quantity: 3 });
    await app.post(`/api/orders/${shipped.id}/place`);
    await app.post(`/api/orders/${shipped.id}/ship`, SHIPMENT);

    const rows = await listOrderExport(app.db.pool);
    expect(rows.map((row) => row.id)).toEqual([shipped.id, placed.id, draft.id]);
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(
        [
          'createdAt',
          'customerId',
          'customerName',
          'deliveryDate',
          'discountCode',
          'id',
          'note',
          'pieces',
          'placedAt',
          'source',
          'status',
          'totalCents',
          'warehouseId',
          'warehouseName',
        ].sort(),
      );
    }

    const [shippedRow, placedRow, draftRow] = rows;
    // an order with no lines has no shipping: its total is 0
    expect(draftRow).toMatchObject({ status: 'draft', deliveryDate: null, totalCents: 0 });
    // net 1000 + 750 shipping = 1750; tax 20% of 1000 = 200; total 1950
    expect(placedRow).toMatchObject({ status: 'placed', totalCents: 1950 });
    const lines = (await getOrder(app.db.pool, shipped.id)).lines;
    expect(shippedRow).toMatchObject({ status: 'shipped', totalCents: orderTotals(lines).totalCents });
    // quantities 1 and 3 on the shipped order, 1 on the placed one, no lines on the draft
    expect([shippedRow, placedRow, draftRow]).toMatchObject([{ pieces: 4 }, { pieces: 1 }, { pieces: 0 }]);
    const fields = parseCsv(ordersCsv(rows)).slice(1);
    expect(fields.map((row) => row.at(-1))).toEqual(['4', '1', '0']);
  });
});

describe('GET /api/orders.csv', () => {
  const HEADER = 'order,customer,status,created,delivery,total,pieces\r\n';
  let app: TestApp;
  let stub: Running;
  let invoiceApp: TestApp;
  beforeAll(async () => {
    app = await startApp();
    stub = await startInvoiceService();
    invoiceApp = await startApp({ invoiceServiceUrl: stub.url });
  });
  afterAll(async () => {
    await app.stop();
    await invoiceApp.stop();
    await stub.stop();
  });

  it('answers only the header for an empty database', async () => {
    const response = await fetch(`${app.base}/api/orders.csv`, { headers: { cookie: `session=${app.session}` } });
    expect(await response.text()).toBe(HEADER);
  });

  it('keeps the same header when an order has a source, and writes no source column', async () => {
    const customer = (await app.post('/api/customers', CUSTOMER)).json;
    await app.post('/api/orders', { customerId: customer.id, note: '', source: 'web' });
    const response = await fetch(`${app.base}/api/orders.csv`, { headers: { cookie: `session=${app.session}` } });
    const text = await response.text();
    expect(text.startsWith(HEADER)).toBe(true);
    expect(text.split('\r\n')[0]).toBe(HEADER.slice(0, -2));
    expect(parseCsv(text)[0]).toEqual(['order', 'customer', 'status', 'created', 'delivery', 'total', 'pieces']);
  });

  describe('with orders', () => {
    const QUOTED = 'Smith, "Ltd"\nDept';
    const FORMULA = '=SUM(A1)';
    let product: { id: number };
    let draft: { id: number };
    let placed: { id: number };
    let invoiced: { id: number };
    let invoiceTotal: number;

    beforeAll(async () => {
      product = await newProduct(invoiceApp, { priceCents: 1000, taxRate: 2000, stock: 10 });
      const withName = async (name: string) => {
        const customer = (await invoiceApp.post('/api/customers', { ...CUSTOMER, name })).json;
        return (await invoiceApp.post('/api/orders', { customerId: customer.id, note: '' })).json;
      };
      // Created in this order, so the export lists them newest first: invoiced, placed, draft.
      draft = await withName(QUOTED);
      placed = await placedOrder(invoiceApp, product.id);
      invoiced = await withName(FORMULA);
      await invoiceApp.post(`/api/orders/${invoiced.id}/lines`, { productId: product.id, quantity: 1 });
      await invoiceApp.post(`/api/orders/${invoiced.id}/place`);
      const invoice = await invoiceApp.post(`/api/orders/${invoiced.id}/invoice`);
      expect(invoice.status).toBe(201);
      invoiceTotal = invoice.json.totalCents;
    });

    async function download() {
      const response = await fetch(`${invoiceApp.base}/api/orders.csv`, {
        headers: { cookie: `session=${invoiceApp.session}` },
      });
      return { response, text: await response.text() };
    }

    it('is sent as an attachment named orders.csv', async () => {
      const { response } = await download();
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('text/csv; charset=utf-8');
      expect(response.headers.get('content-disposition')).toBe('attachment; filename="orders.csv"');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    });

    it('has the header, CRLF line endings and seven fields on every row', async () => {
      const { text } = await download();
      expect(text.startsWith(HEADER)).toBe(true);
      expect(text.endsWith('\r\n')).toBe(true);
      const rows = parseCsv(text);
      expect(rows[0]).toEqual(['order', 'customer', 'status', 'created', 'delivery', 'total', 'pieces']);
      expect(rows.every((row) => row.length === 7)).toBe(true);
    });

    it('has one row per order, in the order of the orders list', async () => {
      const { text } = await download();
      const orders = (await invoiceApp.get('/api/orders')).json.orders;
      const rows = parseCsv(text).slice(1);
      expect(rows.map((row) => row[0])).toEqual(orders.map((order: { id: number }) => String(order.id)));
      expect(rows.map((row) => row[0])).toEqual([String(invoiced.id), String(placed.id), String(draft.id)]);
    });

    it('writes the created date, the status and the delivery date', async () => {
      const { text } = await download();
      const orders = (await invoiceApp.get('/api/orders')).json.orders;
      const rows = parseCsv(text).slice(1);
      orders.forEach((order: { createdAt: string; deliveryDate: string | null; status: string }, index: number) => {
        const row = rows[index]!;
        expect(row[2]).toBe(order.status);
        expect(row[3]).toBe(new Date(order.createdAt).toISOString().slice(0, 10));
        expect(row[4]).toBe(order.deliveryDate ?? '');
      });
      expect(rows[1]![4]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(rows[2]![4]).toBe('');
    });

    it('writes each total with shipping, and the invoice total for an invoiced order', async () => {
      const { text } = await download();
      const rows = parseCsv(text).slice(1);
      const totalOf = async (id: number) =>
        formatCents(orderTotals((await getOrder(invoiceApp.db.pool, id)).lines).totalCents);
      expect(rows[1]![5]).toBe(await totalOf(placed.id));
      // row 2 is the draft from the QUOTED fixture, which has no lines: no shipping, so 0.00
      expect(rows[2]![5]).toBe('0.00');
      expect(rows[0]![5]).toBe(formatCents(invoiceTotal));
    });

    it('quotes a customer name with a comma, quotes and a line break, and reads it back', async () => {
      const { text } = await download();
      expect(text).toContain('"Smith, ""Ltd""\nDept"');
      expect(parseCsv(text).slice(1)[2]![1]).toBe(QUOTED);
    });

    it('writes a customer name that starts with = unchanged', async () => {
      const { text } = await download();
      expect(parseCsv(text).slice(1)[0]![1]).toBe(FORMULA);
    });
  });
});

describe('golden bytes', () => {
  const HEADER = 'order,customer,status,created,delivery,total,pieces\r\n';
  // [customer name as stored, the bytes the export wrote for it before csv-stringify]
  const VECTORS: [string, string][] = [
    ['Harbour Hardware', 'Harbour Hardware'],
    ['Smith, J', '"Smith, J"'],
    ['say "hi"', '"say ""hi"""'],
    ['a\nb', '"a\nb"'],
    ['a\rb', '"a\rb"'],
    ['=SUM(A1)', '=SUM(A1)'],
    [' leading space', ' leading space'],
    ['trailing space ', 'trailing space '],
    ['', ''],
  ];
  let app: TestApp;
  beforeAll(async () => {
    app = await startApp();
  });
  afterAll(() => app.stop());

  async function download(): Promise<string> {
    const response = await fetch(`${app.base}/api/orders.csv`, { headers: { cookie: `session=${app.session}` } });
    return response.text();
  }

  it('is the header alone for an empty export', async () => {
    expect(await download()).toBe(HEADER);
  });

  it('starts with the header in its raw bytes, with no byte order mark', async () => {
    const response = await fetch(`${app.base}/api/orders.csv`, { headers: { cookie: `session=${app.session}` } });
    const bytes = Buffer.from(await response.arrayBuffer());
    expect(bytes.subarray(0, 6).toString('latin1')).toBe('order,');
    expect([...bytes.subarray(0, 3)]).not.toEqual([0xef, 0xbb, 0xbf]);
  });

  it('writes every vector byte for byte, newest order first', async () => {
    const created: number[] = [];
    for (const [name] of VECTORS) {
      const customer = (await app.post('/api/customers', { ...CUSTOMER, name: 'placeholder' })).json;
      // The API trims names and refuses an empty one, so the vector is written into the row directly.
      await app.db.pool.query('UPDATE customers SET name = $1 WHERE id = $2', [name, customer.id]);
      created.push((await app.post('/api/orders', { customerId: customer.id, note: '' })).json.id);
    }
    const listed = (await app.get('/api/orders')).json.orders as { id: number; createdAt: string }[];
    const createdAt = new Map(listed.map((order) => [order.id, order.createdAt]));
    const expected =
      HEADER +
      created
        .map((id, index) => ({ id, field: VECTORS[index]![1] }))
        .reverse()
        .map(
          ({ id, field }) =>
            `${id},${field},draft,${new Date(createdAt.get(id)!).toISOString().slice(0, 10)},,0.00,0\r\n`,
        )
        .join('');
    expect(await download()).toBe(expected);
  });
});
