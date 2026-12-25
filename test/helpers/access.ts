import { expect } from 'vitest';
import { OPEN_ROUTES } from '../../src/accounts/access.js';
import { hashPassword } from '../../src/accounts/passwords.js';
import { createAccount, createSession } from '../../src/accounts/store.js';
import { buildRoutes } from '../../src/app.js';
import { routePatterns } from '../../src/http/router.js';
import { type Answer, type TestApp, startApp } from './app.js';
import { CUSTOMER } from './fixtures.js';
import { newProduct, SHIPMENT } from './orders.js';
import { startRecordingService, type Running } from './invoice-service.js';

/** A request with a raw method and path, an optional session token and an optional JSON body. Redirects are not followed. */
export async function send(
  app: TestApp,
  method: string,
  path: string,
  token?: string,
  body?: unknown,
): Promise<Answer> {
  const headers: Record<string, string> = {};
  if (token !== undefined) headers.cookie = `session=${token}`;
  // A GET or HEAD request has no body; the body is sent only with the other methods.
  const sendsBody = body !== undefined && method !== 'GET' && method !== 'HEAD';
  if (sendsBody) headers['content-type'] = 'application/json';
  const response = await fetch(app.base + path, {
    method,
    headers,
    body: sendsBody ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const type = response.headers.get('content-type') ?? '';
  const text = method === 'HEAD' ? '' : await response.text();
  return {
    status: response.status,
    type,
    text,
    json: type.includes('json') && text !== '' ? JSON.parse(text) : undefined,
    location: response.headers.get('location') ?? '',
  };
}

/**
 * A 403 not_allowed answer: in JSON for an API path, and as the error page for another path. A HEAD answer has no
 * body, so only its status is checked.
 */
export function refusedNotAllowed(answer: Answer, method: string): boolean {
  if (answer.status !== 403) return false;
  if (method === 'HEAD') return true;
  return answer.json?.error?.code === 'not_allowed' || answer.text.includes('data-code="not_allowed"');
}

/** The route list `createApp` builds, as method, path pattern and customer flag. */
export function routeList() {
  return routePatterns(buildRoutes());
}

export const isOpenRoute = (method: string, path: string) =>
  OPEN_ROUTES.some((route) => route.method === method && route.path === path);

/** A path of a route with its :id replaced by 1, so that it can be requested. */
export const concrete = (path: string) => path.replace(':id', '1');

/**
 * The spellings each route is tried with: its method, HEAD, PUT, a trailing slash and a query string. Only the
 * query string is left out of the route match, so each spelling is a path of its own.
 */
export function spellings(method: string, path: string): { method: string; path: string }[] {
  const base = concrete(path);
  const out = [
    { method, path: base },
    { method: 'HEAD', path: base },
    { method: 'PUT', path: base },
    { method, path: `${base}?q=1` },
  ];
  if (base !== '/') out.push({ method, path: `${base}/` });
  return out;
}

/** The ids of the rows the customer checks count, so that a refused call that changed something shows. */
export async function rowCounts(app: TestApp): Promise<Record<string, number>> {
  const tables = ['orders', 'order_lines', 'invoices', 'returns', 'payments', 'emails', 'accounts'];
  const counts: Record<string, number> = {};
  for (const table of tables) {
    counts[table] = (await app.db.pool.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;
  }
  return counts;
}

export interface Party {
  customerId: number;
  email: string;
  /** The session token of the customer's account. */
  token: string;
  draft: number;
  placed: number;
  /** An order with an open invoice. */
  invoiced: number;
  invoice: number;
  /** A shipped order with one recorded return, not paid back. */
  shipped: number;
  ret: number;
  /** The first line of the shipped order. */
  shippedLine: number;
}

export interface World {
  app: TestApp;
  stub: Running & { requests: unknown[] };
  product: { id: number };
  a: Party;
  b: Party;
}

async function idOf(app: TestApp, sql: string, value: number): Promise<number> {
  return (await app.db.pool.query(sql, [value])).rows[0].id;
}

async function customerParty(app: TestApp, product: { id: number }, name: string, email: string): Promise<Party> {
  const customer = (await app.post('/api/customers', { ...CUSTOMER, name, email })).json;
  const accountId = await createAccount(app.db.pool, email, await hashPassword('customer-secret'), 'customer', customer.id);
  const token = await createSession(app.db.pool, accountId);

  const newOrder = async () => (await app.post('/api/orders', { customerId: customer.id, note: '' })).json;
  const withLine = async (id: number) => app.post(`/api/orders/${id}/lines`, { productId: product.id, quantity: 1 });

  const draft = await newOrder();
  await withLine(draft.id);

  const invoiced = await newOrder();
  await withLine(invoiced.id);
  const placedInvoiced = (await app.post(`/api/orders/${invoiced.id}/place`)).json;
  const invoice = (await app.post(`/api/orders/${invoiced.id}/invoice`)).json;
  expect(invoice.id, 'invoice of an order').toBeGreaterThan(0);

  const placed = await newOrder();
  await withLine(placed.id);
  await app.post(`/api/orders/${placed.id}/place`);

  const shipped = await newOrder();
  await withLine(shipped.id);
  const placedShipped = (await app.post(`/api/orders/${shipped.id}/place`)).json;
  await app.post(`/api/orders/${shipped.id}/ship`, SHIPMENT);
  const shippedLine = placedShipped.lines[0].id as number;
  const recorded = await app.post(`/api/orders/${shipped.id}/returns`, {
    condition: 'unopened',
    lines: [{ lineId: shippedLine, quantity: 1 }],
  });
  expect(recorded.status, 'a recorded return').toBe(201);

  return {
    customerId: customer.id,
    email,
    token,
    draft: draft.id,
    placed: placed.id,
    invoiced: placedInvoiced.id,
    invoice: invoice.id,
    shipped: shipped.id,
    ret: await idOf(app, 'SELECT id FROM returns WHERE order_id = $1', shipped.id),
    shippedLine,
  };
}

/**
 * Two customers with one order of each kind, each with an own account and session. The app's invoice service
 * is the real one behind a recording stand-in, so tests can see whether a request reached it.
 */
export async function setupWorld(): Promise<World> {
  const stub = await startRecordingService();
  const app = await startApp({ invoiceServiceUrl: stub.url });
  const product = await newProduct(app, { stock: 100 });
  const a = await customerParty(app, product, 'Harbour Hardware', 'cust-a@example.com');
  const b = await customerParty(app, product, 'Quay Supplies', 'cust-b@example.com');
  return { app, stub, product, a, b };
}

export async function stopWorld(world: World): Promise<void> {
  await world.app.stop();
  await world.stub.stop();
}

/** An id that no order, invoice or return has. */
export const UNKNOWN_ID = 999_999;
