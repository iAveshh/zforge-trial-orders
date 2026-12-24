import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { csvField, csvLine } from '../src/orders/csv.js';
import { getOrder, listOrderExport } from '../src/orders/store.js';
import { orderTotals } from '../src/pricing/price.js';
import { formatCents } from '../src/shared/text.js';
import { startApp, type TestApp } from './helpers/app.js';
import { newOrder, newProduct, placedOrder, SHIPMENT } from './helpers/orders.js';

/** Splits one CSV row (RFC 4180) back into its fields. */
function parseRow(row: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < row.length; index += 1) {
    const char = row[index]!;
    if (quoted) {
      if (char === '"' && row[index + 1] === '"') {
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
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}

describe('csv', () => {
  it('leaves a plain value unchanged', () => {
    expect(csvField('Harbour Hardware')).toBe('Harbour Hardware');
    expect(csvField('')).toBe('');
  });

  it('does not change a leading =', () => {
    expect(csvField('=SUM(A1)')).toBe('=SUM(A1)');
  });

  it('quotes a comma, a quote, a carriage return and a line feed', () => {
    expect(csvField('Smith, J')).toBe('"Smith, J"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('a\nb')).toBe('"a\nb"');
    expect(csvField('a\rb')).toBe('"a\rb"');
  });

  it('ends each line with CRLF and quotes the fields that need it', () => {
    expect(csvLine(['a', 'b,c'])).toBe('a,"b,c"\r\n');
  });

  it('parses back the tricky values', () => {
    const values = ['Smith, J', 'say "hi"', 'line one\r\nline two', '=SUM(A1)'];
    const row = csvLine(values);
    expect(parseRow(row.slice(0, -2))).toEqual(values);
  });

  it('formats an order with no lines as 7.50', () => {
    expect(formatCents(750)).toBe('7.50');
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
        ['createdAt', 'customerId', 'customerName', 'deliveryDate', 'id', 'note', 'placedAt', 'status', 'totalCents'].sort(),
      );
    }

    const [shippedRow, placedRow, draftRow] = rows;
    expect(draftRow).toMatchObject({ status: 'draft', deliveryDate: null, totalCents: 750 });
    // net 1000 + 750 shipping = 1750; tax 20% of 1000 = 200; total 1950
    expect(placedRow).toMatchObject({ status: 'placed', totalCents: 1950 });
    const lines = (await getOrder(app.db.pool, shipped.id)).lines;
    expect(shippedRow).toMatchObject({ status: 'shipped', totalCents: orderTotals(lines).totalCents });
  });
});
