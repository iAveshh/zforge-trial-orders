import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER, WIDGET } from './helpers/fixtures.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';

let app: TestApp;
let invoice: Running;
beforeAll(async () => {
  invoice = await startInvoiceService();
  app = await startApp({ invoiceServiceUrl: invoice.url });
});
afterAll(async () => {
  await app.stop();
  await invoice.stop();
});

describe('health', () => {
  it('answers ok', async () => {
    const response = await app.get('/health');
    expect(response.status).toBe(200);
    expect(response.json).toEqual({ status: 'ok', database: 'ok', invoiceService: 'ok' });
  });
});

describe('products', () => {
  it('adds a product and lists it', async () => {
    const created = await app.post('/api/products', WIDGET);
    expect(created.status).toBe(201);
    expect(created.json).toMatchObject({ ...WIDGET, id: expect.any(Number) });
    const list = await app.get('/api/products');
    expect(list.json.products).toContainEqual(created.json);
  });

  it('refuses a code that is taken', async () => {
    const product = { ...WIDGET, code: 'TAKEN-1' };
    expect((await app.post('/api/products', product)).status).toBe(201);
    const response = await app.post('/api/products', product);
    expect(response.status).toBe(409);
    expect(response.json.error.code).toBe('code_taken');
  });

  it.each([
    ['a missing name', { name: '  ' }],
    ['a price with a fraction', { priceCents: 1.5 }],
    ['a price as text', { priceCents: '100' }],
    ['a negative price', { priceCents: -1 }],
    ['a tax rate over 100%', { taxRate: 10001 }],
    ['negative stock', { stock: -1 }],
    ['a huge weight', { weightGrams: 1e12 }],
    ['a zero byte in the name', { name: 'a\u0000b' }],
  ])('refuses %s', async (_name, change) => {
    const response = await app.post('/api/products', { ...WIDGET, code: 'NEW-1', ...change });
    expect(response.status).toBe(400);
    expect(response.json.error).toEqual({ code: 'invalid_input', message: expect.any(String) });
  });

  it('adds a product from the form, with amounts in units', async () => {
    const response = await app.form('/products', {
      code: 'GAD-1',
      name: 'Gadget',
      price: '0.29',
      taxRate: '5.5',
      stock: '3',
      reorderLevel: '1',
      weightGrams: '50',
    });
    expect(response.status).toBe(303);
    expect(response.location).toBe('/products');
    const list = await app.get('/api/products');
    expect(list.json.products).toContainEqual(expect.objectContaining({ code: 'GAD-1', priceCents: 29, taxRate: 550 }));
    const page = await app.get('/products');
    expect(page.type).toContain('text/html');
    expect(page.text).toContain('Gadget');
    expect(page.text).toContain('0.29');
    expect(page.text).toContain('5.50%');
  });

  it('shows the reason when the form is wrong', async () => {
    const response = await app.form('/products', { code: 'X', name: 'X', price: 'free' });
    expect(response.status).toBe(400);
    expect(response.text).toContain('Price');
  });
});

describe('customers', () => {
  it('adds a customer and lists them', async () => {
    const created = await app.post('/api/customers', CUSTOMER);
    expect(created.status).toBe(201);
    expect((await app.get('/api/customers')).json.customers).toContainEqual(created.json);
  });

  it('refuses an email address without @', async () => {
    const response = await app.post('/api/customers', { ...CUSTOMER, email: 'nobody' });
    expect(response.status).toBe(400);
  });

  it('adds a customer from the form', async () => {
    const response = await app.form('/customers', { ...CUSTOMER, name: 'Mill Lane Stores' });
    expect(response.status).toBe(303);
    expect((await app.get('/customers')).text).toContain('Mill Lane Stores');
  });

  it('escapes a name on the page', async () => {
    await app.post('/api/customers', { ...CUSTOMER, name: '<script>alert("x")</script>' });
    const page = await app.get('/customers');
    expect(page.text).not.toContain('<script>');
    expect(page.text).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
  });
});

describe('requests', () => {
  it.each([
    ['https://elsewhere.example.com'],
    ['null'],
    ['not a url'],
  ])('refuses a change from the origin %s', async (origin) => {
    const before = (await app.get('/api/customers')).json.customers.length;
    const response = await app.form('/customers', CUSTOMER, { origin });
    expect(response.status).toBe(403);
    const api = await fetch(`${app.base}/api/customers`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: JSON.stringify(CUSTOMER),
    });
    expect(api.status).toBe(403);
    expect((await app.get('/api/customers')).json.customers).toHaveLength(before);
  });

  it('refuses a body over 100 kB', async () => {
    const big = { ...CUSTOMER, name: 'x'.repeat(101 * 1024) };
    expect((await app.post('/api/customers', big)).status).toBe(413);
    expect((await app.form('/customers', big)).status).toBe(413);
  });

  it('refuses a body over 100 kB sent in pieces without a length', async () => {
    const chunk = new TextEncoder().encode('x'.repeat(64 * 1024));
    let sent = 0;
    const body = new ReadableStream({
      pull(controller) {
        if (sent++ < 3) controller.enqueue(chunk);
        else controller.close();
      },
    });
    const response = await fetch(`${app.base}/api/customers`, { method: 'POST', body, duplex: 'half' } as RequestInit);
    expect(response.status).toBe(413);
  });

  it.each(['{', '[1]', 'null', '"text"'])('refuses the body %s', async (body) => {
    expect((await app.post('/api/customers', body)).status).toBe(400);
  });

  it.each(['/nothing', '/api/nothing', '//', '/api/products/abc', '/%'])('answers 404 for %s', async (path) => {
    expect((await app.get(path)).status).toBe(404);
  });
});
