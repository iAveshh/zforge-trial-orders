import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';
import { newProduct, placedOrder } from './helpers/orders.js';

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

/** The Price and Tax cells of the product with this code, on the products page at this path. */
async function cells(code: string, path = '/products'): Promise<string[]> {
  const page = (await app.get(path)).text;
  const row = page.split('<tr>').find((part) => part.includes(`<td>${code}</td>`))!;
  return [...row.matchAll(/<td class="number">([^<]*)<\/td>/g)].slice(0, 2).map((match) => match[1]!);
}

describe('prices on the products page', () => {
  it.each([
    ['R-123450', 123450, '1235'],
    ['R-123449', 123449, '1234'],
    ['R-10000', 10000, '100'],
    ['R-9999', 9999, '99.99'],
    ['R-29', 29, '0.29'],
  ])('shows %s (%i cents) as %s', async (code, priceCents, shown) => {
    await newProduct(app, { code, priceCents, taxRate: 2000 });
    expect(await cells(code)).toEqual([shown, '20.00%']);
  });

  it('rounds in the search results too', async () => {
    await newProduct(app, { code: 'FIND-1', priceCents: 123450 });
    expect((await cells('FIND-1', '/products?q=FIND-1'))[0]).toBe('1235');
  });

  it('keeps the decimals of a tax rate of 100.00%', async () => {
    await newProduct(app, { code: 'TAX-100', priceCents: 500, taxRate: 10000 });
    expect(await cells('TAX-100')).toEqual(['5.00', '100.00%']);
  });
});

describe('the exact price elsewhere', () => {
  it('stays in the API, on the order and on the invoice', async () => {
    const product = await newProduct(app, { code: 'EXACT-1', priceCents: 123450, taxRate: 2000 });
    const listed = (await app.get('/api/products?q=EXACT-1')).json.products;
    expect(listed[0].priceCents).toBe(123450);

    // Two pieces, so the unit price and the line net are different cells.
    const order = await placedOrder(app, product.id, 2);
    const orderPage = (await app.get(`/orders/${order.id}`)).text;
    expect(orderPage).toContain('<td class="number">1234.50</td>');
    expect(orderPage).toMatch(/<dt>Total<\/dt>\s*<dd>2962\.80<\/dd>/);

    const invoice = (await app.post(`/api/orders/${order.id}/invoice`)).json;
    expect(invoice).toMatchObject({ netCents: 246900, taxCents: 49380, totalCents: 296280 });
    const invoicePage = (await app.get(`/invoices/${invoice.id}`)).text;
    expect(invoicePage).toContain('<td class="number">1234.50</td>');
    expect(invoicePage).toContain('<td class="number">2469.00</td>');
    expect(invoicePage).toMatch(/<dd>2962\.80<\/dd>/);
  });
});
