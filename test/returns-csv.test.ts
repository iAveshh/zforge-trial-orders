import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { returnsCsv } from '../src/reports/csv.js';
import type { ReturnsRow } from '../src/reports/store.js';
import { send } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER } from './helpers/fixtures.js';
import { newOrder, SHIPMENT } from './helpers/orders.js';

const HEADER = 'code,name,unopened,damaged,refunds\r\n';
const PATH = '/api/reports/returns.csv';

function row(fields: Partial<ReturnsRow>): ReturnsRow {
  return { productId: 1, code: 'A-1', name: 'Alpha', unopened: 1, damaged: 0, refundCents: 1250, ...fields };
}

describe('returnsCsv', () => {
  it('is the header alone with no rows (AC3, AC8)', () => {
    expect(returnsCsv([])).toBe(HEADER);
  });

  it('writes the rows in the order given, with amounts as on the page and CR LF ends (AC5, AC6)', () => {
    const csv = returnsCsv([row({ code: 'B-2', name: 'Bolt', unopened: 0, damaged: 3, refundCents: 5 }), row({})]);
    expect(csv).toBe(`${HEADER}B-2,Bolt,0,3,0.05\r\nA-1,Alpha,1,0,12.50\r\n`);
  });

  it('quotes a comma, a quote and a line break as the orders export does (AC7)', () => {
    const vectors: [string, string][] = [
      ['Smith, J', '"Smith, J"'],
      ['say "hi"', '"say ""hi"""'],
      ['a\nb', '"a\nb"'],
      ['a\rb', '"a\rb"'],
      ['=SUM(A1)', '=SUM(A1)'],
    ];
    for (const [name, field] of vectors) {
      expect(returnsCsv([row({ name })])).toBe(`${HEADER}A-1,${field},1,0,12.50\r\n`);
    }
  });
});

function product(code: string, name: string, priceCents: number, taxRate: number) {
  return { code, name, priceCents, taxRate, stock: 10, reorderLevel: 0, weightGrams: 0 };
}

async function sessionOf(app: TestApp, email: string, role: 'staff' | 'customer'): Promise<string> {
  const customerId =
    role === 'customer' ? (await app.post('/api/customers', { ...CUSTOMER, email })).json.id : undefined;
  const id = await createAccount(app.db.pool, email, await hashPassword('secret-password'), role, customerId);
  return createSession(app.db.pool, id);
}

describe('the returns report download', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startApp();
    const apple = (await app.post('/api/products', product('RC-A', 'Apple', 333, 2000))).json;
    const bolt = (await app.post('/api/products', product('RC-B', 'Bolt, large', 100, 0))).json;

    const order = await newOrder(app);
    await app.post(`/api/orders/${order.id}/lines`, { productId: bolt.id, quantity: 2 });
    await app.post(`/api/orders/${order.id}/lines`, { productId: apple.id, quantity: 3 });
    await app.post(`/api/orders/${order.id}/place`);
    const shipped = await app.post(`/api/orders/${order.id}/ship`, SHIPMENT);
    expect(shipped.status).toBe(200);
    const [boltLine, appleLine] = shipped.json.lines;

    for (const body of [
      { condition: 'damaged', lines: [{ lineId: boltLine.id, quantity: 1 }] },
      { condition: 'unopened', lines: [{ lineId: appleLine.id, quantity: 2 }] },
      { condition: 'damaged', lines: [{ lineId: appleLine.id, quantity: 1 }] },
    ]) {
      expect((await app.post(`/api/orders/${order.id}/returns`, body)).status).toBe(201);
    }
  });
  afterAll(() => app.stop());

  it('has a "Download as CSV" link above the table (AC1)', async () => {
    const page = (await app.get('/reports/returns')).text;
    const link = `<a class="button" href="${PATH}">Download as CSV</a>`;
    expect(page).toContain(link);
    expect(page.indexOf(link)).toBeLessThan(page.indexOf('<table>'));
  });

  it('downloads returns-report.csv with the products, order and figures of the page (AC2, AC3, AC4)', async () => {
    const response = await fetch(app.base + PATH, { headers: { cookie: `session=${app.session}` } });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(response.headers.get('content-disposition')).toBe('attachment; filename="returns-report.csv"');
    expect(await response.text()).toBe(`${HEADER}RC-A,Apple,2,1,11.99\r\nRC-B,"Bolt, large",0,1,1.00\r\n`);
  });

  it('lets a staff account download the file (AC11)', async () => {
    const answer = await send(app, 'GET', PATH, await sessionOf(app, 'staff-csv@example.com', 'staff'));
    expect(answer.status).toBe(200);
    expect(answer.text.startsWith(HEADER)).toBe(true);
  });

  it('refuses a customer account with 403 not_allowed (AC9)', async () => {
    const answer = await send(app, 'GET', PATH, await sessionOf(app, 'cust-csv@example.com', 'customer'));
    expect(answer.status).toBe(403);
    expect(answer.json?.error?.code).toBe('not_allowed');
    expect(answer.text).not.toContain('RC-A');
  });

  it('refuses a request without a session with 401 sign_in_required (AC10)', async () => {
    const answer = await send(app, 'GET', PATH);
    expect(answer.status).toBe(401);
    expect(answer.json?.error?.code).toBe('sign_in_required');
  });
});

describe('the returns report download with no returns', () => {
  it('keeps the link on the page and answers the header alone (AC1, AC8)', async () => {
    const app = await startApp();
    try {
      expect((await app.get('/reports/returns')).text).toContain('>Download as CSV</a>');
      expect((await app.get(PATH)).text).toBe(HEADER);
    } finally {
      await app.stop();
    }
  });
});

describe('API documentation', () => {
  it('documents the returns report download as for admin and staff only', () => {
    const docs = readFileSync(new URL('../docs/api.md', import.meta.url), 'utf8');
    const line = docs.split('\n').find((text) => text.includes(`GET ${PATH}`)) ?? '';
    expect(line).toContain('returns-report.csv');
    expect(line).toContain('code,name,unopened,damaged,refunds');
    expect(line).toContain('admin and staff only');
  });
});
