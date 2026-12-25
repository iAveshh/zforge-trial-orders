import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { send } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';
import { CUSTOMER, WIDGET } from './helpers/fixtures.js';
import { SHIPMENT } from './helpers/orders.js';
import { startInvoiceService, type Running } from './helpers/invoice-service.js';

// Only an admin cancels a placed order. Staff cancel drafts only; a customer cancels nothing.
// The app is started without its own session, so each request names the token it is sent with.

let service: Running;
let app: TestApp;
let admin: string;
let staff: string;
let customer: string;
let customerId: number;
let productId: number;

beforeAll(async () => {
  service = await startInvoiceService();
  app = await startApp({ session: false, invoiceServiceUrl: service.url });
  const adminId = await createAccount(app.db.pool, 'admin@cancel.example.com', await hashPassword('admin-secret'), 'admin', null);
  admin = await createSession(app.db.pool, adminId);
  const staffId = await createAccount(app.db.pool, 'staff@cancel.example.com', await hashPassword('staff-secret'), 'staff', null);
  staff = await createSession(app.db.pool, staffId);
  customerId = (await send(app, 'POST', '/api/customers', admin, CUSTOMER)).json.id;
  const customerAccount = await createAccount(
    app.db.pool,
    'customer@cancel.example.com',
    await hashPassword('customer-secret'),
    'customer',
    customerId,
  );
  customer = await createSession(app.db.pool, customerAccount);
  productId = (await send(app, 'POST', '/api/products', admin, { ...WIDGET, code: 'CANCEL-1', stock: 100 })).json.id;
});

afterAll(async () => {
  await app.stop();
  await service.stop();
});

const api = (method: string, path: string, token: string, body?: unknown) => send(app, method, path, token, body);

async function draftOrder(): Promise<number> {
  const id = (await api('POST', '/api/orders', admin, { customerId, note: '' })).json.id;
  await api('POST', `/api/orders/${id}/lines`, admin, { productId, quantity: 1 });
  return id;
}

async function placedOrder(): Promise<number> {
  const id = await draftOrder();
  expect((await api('POST', `/api/orders/${id}/place`, admin)).status).toBe(200);
  return id;
}

async function invoicedOrder(): Promise<number> {
  const id = await placedOrder();
  expect((await api('POST', `/api/orders/${id}/invoice`, admin)).status).toBe(201);
  return id;
}

async function shippedOrder(): Promise<number> {
  const id = await placedOrder();
  expect((await api('POST', `/api/orders/${id}/ship`, admin, SHIPMENT)).status).toBe(200);
  return id;
}

const statusOf = async (id: number): Promise<string> =>
  (await app.db.pool.query('SELECT status FROM orders WHERE id = $1', [id])).rows[0].status;

describe('cancel rights', () => {
  it('criterion 1: staff API cancel of a placed order is refused 403 not_allowed and changes nothing', async () => {
    const id = await placedOrder();
    const answer = await api('POST', `/api/orders/${id}/cancel`, staff);
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('not_allowed');
    expect(await statusOf(id)).toBe('placed');
  });

  it('criterion 2: staff form cancel of a placed order is refused 403 not_allowed and changes nothing', async () => {
    const id = await placedOrder();
    const answer = await app.form(`/orders/${id}/cancel`, {}, { cookie: `session=${staff}` });
    expect(answer.status).toBe(403);
    expect(answer.text).toContain('data-code="not_allowed"');
    expect(await statusOf(id)).toBe('placed');
  });

  it('criterion 3: staff order page of a placed order has no cancel form', async () => {
    const id = await placedOrder();
    const page = await api('GET', `/orders/${id}`, staff);
    expect(page.status).toBe(200);
    expect(page.text).not.toContain(`action="/orders/${id}/cancel"`);
  });

  it('criterion 4: staff order page of a draft has the Cancel order button, and the form cancels the draft', async () => {
    const id = await draftOrder();
    const page = await api('GET', `/orders/${id}`, staff);
    expect(page.text).toContain('Cancel order');
    expect(page.text).toContain(`action="/orders/${id}/cancel"`);
    const answer = await app.form(`/orders/${id}/cancel`, {}, { cookie: `session=${staff}` });
    expect(answer.status).toBe(303);
    expect(answer.location).toBe(`/orders/${id}`);
    expect(await statusOf(id)).toBe('cancelled');
  });

  it('criterion 5: staff API cancel of a draft is 200 and cancels it', async () => {
    const id = await draftOrder();
    const answer = await api('POST', `/api/orders/${id}/cancel`, staff);
    expect(answer.status).toBe(200);
    expect(answer.json.status).toBe('cancelled');
    expect(await statusOf(id)).toBe('cancelled');
  });

  it('criterion 6: admin API cancel of a draft and of a placed order is 200 and cancels both', async () => {
    const draft = await draftOrder();
    const placed = await placedOrder();
    expect((await api('POST', `/api/orders/${draft}/cancel`, admin)).status).toBe(200);
    expect((await api('POST', `/api/orders/${placed}/cancel`, admin)).status).toBe(200);
    expect(await statusOf(draft)).toBe('cancelled');
    expect(await statusOf(placed)).toBe('cancelled');
  });

  it('criterion 7: admin order page of a placed order has the Cancel order button', async () => {
    const id = await placedOrder();
    const page = await api('GET', `/orders/${id}`, admin);
    expect(page.text).toContain('Cancel order');
    expect(page.text).toContain(`action="/orders/${id}/cancel"`);
  });

  it('criterion 8: customer cancel of a placed order is refused 403 not_allowed, as before', async () => {
    const id = await placedOrder();
    const answer = await api('POST', `/api/orders/${id}/cancel`, customer);
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('not_allowed');
    expect(await statusOf(id)).toBe('placed');
  });

  it('criterion 9: admin cancel of an invoiced order is 409 invoiced', async () => {
    const id = await invoicedOrder();
    const answer = await api('POST', `/api/orders/${id}/cancel`, admin);
    expect(answer.status).toBe(409);
    expect(answer.json.error.code).toBe('invoiced');
    expect(await statusOf(id)).toBe('placed');
  });

  it('criterion 10: staff cancel of a shipped order is 409 wrong_status', async () => {
    const id = await shippedOrder();
    const answer = await api('POST', `/api/orders/${id}/cancel`, staff);
    expect(answer.status).toBe(409);
    expect(answer.json.error.code).toBe('wrong_status');
    expect(await statusOf(id)).toBe('shipped');
  });

  it('criterion 11: staff cancel of an invoiced placed order is 403 not_allowed, not 409', async () => {
    const id = await invoicedOrder();
    const answer = await api('POST', `/api/orders/${id}/cancel`, staff);
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('not_allowed');
    expect(await statusOf(id)).toBe('placed');
  });
});
