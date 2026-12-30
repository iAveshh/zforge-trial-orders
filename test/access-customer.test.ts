import { createSession } from '../src/accounts/store.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  isOpenRoute,
  refusedNotAllowed,
  rowCounts,
  routeList,
  send,
  setupWorld,
  spellings,
  stopWorld,
  type World,
} from './helpers/access.js';
import { SHIPMENT } from './helpers/orders.js';

// The customer list of the spec: the routes a customer may call. Every other route answers 403 not_allowed.
const CUSTOMER_LIST = new Set([
  'GET /',
  'GET /orders',
  'GET /orders/:id',
  'GET /invoices/:id',
  'GET /invoices/:id/print',
  'GET /returns/:id/print',
  'GET /api/me',
  'GET /api/orders',
  'GET /api/orders.csv',
  'GET /api/orders/:id',
  'GET /api/orders/:id/returns',
]);

describe('a customer account changes nothing and reads only its own list (criteria 6 and 7)', () => {
  let world: World;

  beforeAll(async () => {
    world = await setupWorld();
  });

  afterAll(async () => {
    await stopWorld(world);
  });

  it('answers 403 not_allowed to every route that changes data, in every spelling, and changes no row', async () => {
    const { app, a } = world;
    const before = await rowCounts(app);
    const failures: string[] = [];
    const changing = routeList().filter((route) => route.method !== 'GET' && !isOpenRoute(route.method, route.path));
    expect(changing.length).toBeGreaterThan(5);
    for (const route of changing) {
      for (const attempt of spellings(route.method, route.path)) {
        const answer = await send(app, attempt.method, attempt.path, a.token, {});
        if (!refusedNotAllowed(answer, attempt.method)) {
          failures.push(`${attempt.method} ${attempt.path} -> ${answer.status}`);
        }
      }
    }
    expect(failures).toEqual([]);
    expect(await rowCounts(app)).toEqual(before);
  });

  it('answers 403 not_allowed to the named writes, on its own order and on another customer’s order', async () => {
    const { app, a, b, product } = world;
    const before = await rowCounts(app);
    const calls: [string, string, unknown][] = [['POST', '/api/orders', { customerId: a.customerId, note: 'x' }]];
    for (const order of [a.draft, b.draft]) {
      const { rows } = await app.db.pool.query('SELECT id FROM order_lines WHERE order_id = $1', [order]);
      const lineId = rows[0].id as number;
      calls.push(
        ['POST', `/api/orders/${order}/remove-line`, { lineId }],
        ['POST', `/api/orders/${order}/lines`, { productId: product.id, quantity: 1 }],
        ['POST', `/api/orders/${order}/place`, undefined],
        ['POST', `/api/orders/${order}/cancel`, undefined],
        ['POST', `/api/orders/${order}/ship`, SHIPMENT],
        ['POST', `/api/orders/${order}/invoice`, undefined],
        ['POST', `/api/orders/${order}/returns`, { condition: 'damaged', lines: [] }],
      );
    }
    calls.push(
      ['POST', `/api/returns/${b.ret}/refund`, undefined],
      ['POST', `/api/invoices/${b.invoice}/pay`, { cardToken: 'tok_ok' }],
      ['POST', `/api/invoices/${a.invoice}/pay`, { cardToken: 'tok_ok' }],
      ['POST', '/api/emails/1/resend', undefined],
    );
    for (const [method, path, body] of calls) {
      const answer = await send(app, method, path, a.token, body);
      expect(answer.status, `${method} ${path}`).toBe(403);
      expect(answer.json?.error?.code, `${method} ${path}`).toBe('not_allowed');
    }
    expect(await rowCounts(app)).toEqual(before);
  });

  it('gives a customer no Remove button, and answers the remove-line form 403', async () => {
    const { app, a } = world;
    const before = await rowCounts(app);
    const page = await send(app, 'GET', `/orders/${a.draft}`, a.token);
    expect(page.status).toBe(200);
    expect(page.text).not.toContain('/remove-line');
    const { rows } = await app.db.pool.query('SELECT id FROM order_lines WHERE order_id = $1', [a.draft]);
    const answer = await send(app, 'POST', `/orders/${a.draft}/remove-line`, a.token, { lineId: rows[0].id });
    expect(refusedNotAllowed(answer, 'POST')).toBe(true);
    expect(await rowCounts(app)).toEqual(before);
  });

  it('answers 403 not_allowed to every read route that is not in the customer list, in every spelling', async () => {
    const { app, a } = world;
    const failures: string[] = [];
    for (const route of routeList()) {
      if (route.method !== 'GET' || isOpenRoute(route.method, route.path)) continue;
      if (CUSTOMER_LIST.has(`${route.method} ${route.path}`)) continue;
      for (const attempt of spellings(route.method, route.path)) {
        const answer = await send(app, attempt.method, attempt.path, a.token);
        if (!refusedNotAllowed(answer, attempt.method)) {
          failures.push(`${attempt.method} ${attempt.path} -> ${answer.status}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('answers an unknown path, and the spellings of the open routes, 403 not_allowed to a customer', async () => {
    const { app, a } = world;
    for (const [method, path] of [
      ['GET', '/api/nope'],
      ['GET', '/nope'],
      ['HEAD', '/health'],
      ['GET', '/health/'],
    ]) {
      const answer = await send(app, method, path, a.token);
      expect(refusedNotAllowed(answer, method), `${method} ${path}`).toBe(true);
    }
  });

  it('keeps GET /health open to a customer, and sign-out ends the customer session with 204', async () => {
    const { app } = world;
    const health = await send(app, 'GET', '/health', world.a.token);
    expect([200, 503]).toContain(health.status);

    const { rows } = await app.db.pool.query('SELECT id FROM accounts WHERE email = $1', [world.a.email]);
    const token = await createSession(app.db.pool, rows[0].id);
    const out = await send(app, 'POST', '/api/sign-out', token);
    expect(out.status).toBe(204);
    expect((await send(app, 'GET', '/api/me', token)).status).toBe(401);
  });
});

describe('a customer account never sees the customer note (acceptance criterion 6)', () => {
  const MARKER = 'Customer note 225';
  let world: World;

  beforeAll(async () => {
    world = await setupWorld();
    const { app, a } = world;
    // Staff sets the note; the customer account then asks for every page and answer it may reach.
    const saved = await app.form(`/customers/${a.customerId}/note`, { note: MARKER });
    expect(saved.status).toBe(303);
  });

  afterAll(async () => {
    await stopWorld(world);
  });

  const storedNote = async (app: World['app'], customerId: number) =>
    (await app.db.pool.query('SELECT note FROM customers WHERE id = $1', [customerId])).rows[0].note;

  it('refuses the customer page, the note route and the price-list route to the customer, and keeps the note', async () => {
    const { app, a } = world;
    for (const [method, path, body] of [
      ['GET', `/customers/${a.customerId}`, undefined],
      ['POST', `/customers/${a.customerId}/note`, { note: 'Changed by customer' }],
      ['POST', `/customers/${a.customerId}/price-list`, { priceListId: null }],
    ] as const) {
      const answer = await send(app, method, path, a.token, body);
      expect(refusedNotAllowed(answer, method), `${method} ${path}`).toBe(true);
      expect(answer.text).not.toContain(MARKER);
    }
    expect(await storedNote(app, a.customerId)).toBe(MARKER);
  });

  it('shows the note in no page or answer the customer may reach', async () => {
    const { app, a } = world;
    const reachable = [
      '/',
      '/orders',
      `/orders/${a.placed}`,
      `/invoices/${a.invoice}`,
      `/invoices/${a.invoice}/print`,
      `/returns/${a.ret}/print`,
      '/api/me',
      '/api/orders',
      '/api/orders.csv',
      `/api/orders/${a.placed}`,
      `/api/orders/${a.placed}/returns`,
    ];
    for (const path of reachable) {
      const answer = await send(app, 'GET', path, a.token);
      // The start page sends a customer on to its orders (303); every other path answers 200.
      expect([200, 303], `GET ${path}`).toContain(answer.status);
      expect(answer.text, `GET ${path}`).not.toContain(MARKER);
    }
  });

  it('refuses the accounts pages to the customer, and they do not contain the note', async () => {
    const { app, a } = world;
    for (const path of ['/accounts', '/api/accounts']) {
      const answer = await send(app, 'GET', path, a.token);
      expect(refusedNotAllowed(answer, 'GET'), `GET ${path}`).toBe(true);
      expect(answer.text).not.toContain(MARKER);
    }
  });
});
