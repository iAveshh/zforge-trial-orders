import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPEN_ROUTES } from '../src/accounts/access.js';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { buildRoutes } from '../src/app.js';
import { routePatterns } from '../src/http/router.js';
import { startApp, type Answer, type TestApp } from './helpers/app.js';
import { spellings } from './helpers/access.js';

// The expected lists are typed here, not read from the code: a route opened or customer-allowed by mistake
// fails the checks below.
const OPEN_TYPED = [
  'GET /health',
  'GET /sign-in',
  'POST /sign-in',
  'POST /api/sign-in',
  'POST /api/sign-out',
];
const CUSTOMER_TYPED = [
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
];

const key = (method: string, path: string) => `${method} ${path}`;
const isApi = (path: string) => path.startsWith('/api/');

describe('the route lists', () => {
  it('has exactly the five open routes of the spec', () => {
    expect(OPEN_ROUTES.map((route) => key(route.method, route.path)).sort()).toEqual([...OPEN_TYPED].sort());
  });

  it('has exactly the eleven customer routes of the spec', () => {
    const allowed = routePatterns(buildRoutes())
      .filter((route) => route.customerAllowed)
      .map((route) => key(route.method, route.path));
    expect(allowed.sort()).toEqual([...CUSTOMER_TYPED].sort());
  });
});

describe('without a session', () => {
  let app: TestApp;

  beforeEach(async () => {
    app = await startApp({ session: false });
  });

  afterEach(async () => {
    await app.stop();
  });

  it('sends every route of the real route list to sign-in or 401, with every spelling', async () => {
    const failures: string[] = [];
    const open = new Set(OPEN_TYPED);
    for (const route of routePatterns(buildRoutes())) {
      if (open.has(key(route.method, route.path))) continue;
      for (const attempt of spellings(route.method, route.path)) {
        const answer: Answer = await rawRequest(app, attempt.method, attempt.path);
        const label = `${attempt.method} ${attempt.path}`;
        if (isApi(attempt.path)) {
          if (answer.status !== 401 || (attempt.method !== 'HEAD' && answer.json?.error?.code !== 'sign_in_required')) {
            failures.push(`${label} -> ${answer.status}`);
          }
        } else if (answer.status !== 303 || answer.location !== '/sign-in') {
          failures.push(`${label} -> ${answer.status} ${answer.location}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('answers an unknown path the same way: 401 under /api/, 303 for a page', async () => {
    expect((await app.get('/api/nope')).status).toBe(401);
    expect((await app.get('/api/nope')).json.error.code).toBe('sign_in_required');
    const page = await app.get('/nope');
    expect(page.status).toBe(303);
    expect(page.location).toBe('/sign-in');
  });

  it('answers the spellings of the open routes as unknown paths', async () => {
    for (const [method, path] of [
      ['HEAD', '/health'],
      ['GET', '/health/'],
    ]) {
      const answer = await rawRequest(app, method, path);
      expect(answer.status, `${method} ${path}`).toBe(303);
      expect(answer.location).toBe('/sign-in');
    }
  });

  it('keeps GET /health open: it answers 200 or 503 as it does today', async () => {
    const answer = await app.get('/health');
    expect([200, 503]).toContain(answer.status);
    expect(answer.json.status).toMatch(/^(ok|down)$/);
  });

  it('keeps GET /sign-in and POST /sign-in open', async () => {
    expect((await app.get('/sign-in')).status).toBe(200);
    const form = await app.form('/sign-in', { email: 'nobody@example.com', password: 'nope' });
    expect(form.status).toBe(401);
    expect(form.text).toContain('data-code="wrong_credentials"');
  });

  it('keeps POST /api/sign-in open', async () => {
    const answer = await app.post('/api/sign-in', { email: 'nobody@example.com', password: 'nope' });
    expect(answer.status).toBe(401);
    expect(answer.json.error.code).toBe('wrong_credentials');
  });

  it('answers POST /api/sign-out 204 with no session', async () => {
    expect((await app.post('/api/sign-out')).status).toBe(204);
  });

  it('answers POST /api/sign-out 204 and deletes the session of a cookie', async () => {
    const id = await createAccount(app.db.pool, 'out@example.com', await hashPassword('secret'), 'admin', null);
    const token = await createSession(app.db.pool, id);
    const answer = await rawRequest(app, 'POST', '/api/sign-out', `session=${token}`);
    expect(answer.status).toBe(204);
    expect((await app.db.pool.query('SELECT count(*)::int AS n FROM sessions')).rows[0].n).toBe(0);
  });

  it('answers a request with a session of an expired row like one with no session', async () => {
    const id = await createAccount(app.db.pool, 'old@example.com', await hashPassword('secret'), 'admin', null);
    const token = await createSession(app.db.pool, id);
    await app.db.pool.query(`UPDATE sessions SET expires_at = now() - interval '1 day'`);
    const page = await rawRequest(app, 'GET', '/orders', `session=${token}`);
    expect(page.status).toBe(303);
    expect(page.location).toBe('/sign-in');
    const api = await rawRequest(app, 'GET', '/api/orders', `session=${token}`);
    expect(api.status).toBe(401);
    expect(JSON.parse(api.text).error.code).toBe('sign_in_required');
  });

  it('answers the body checks before the session check, for a caller with no cookie', async () => {
    const tooLarge = await app.post('/api/orders', { note: 'x'.repeat(110_000) });
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.json.error.code).toBe('too_large');
    const malformed = await app.post('/api/orders', '{not json');
    expect(malformed.status).toBe(400);
    expect(malformed.json.error.code).toBe('invalid_input');
  });

  it('answers a foreign Origin on a POST 403 before the session check, and creates no row', async () => {
    const response = await fetch(app.base + '/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://evil.example' },
      body: JSON.stringify({ customerId: 1 }),
    });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('foreign_origin');
    expect((await app.db.pool.query('SELECT count(*)::int AS n FROM orders')).rows[0].n).toBe(0);
  });
});

describe('with a session', () => {
  let app: TestApp;

  beforeEach(async () => {
    app = await startApp();
  });

  afterEach(async () => {
    await app.stop();
  });

  it('answers GET /health 503 down within 5 s when the database is down, and does no session lookup', async () => {
    const spy = vi.spyOn(app.db.pool, 'query').mockRejectedValue(new Error('the database is down'));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const started = Date.now();
      const answer = await app.get('/health');
      expect(Date.now() - started).toBeLessThan(5000);
      expect(answer.status).toBe(503);
      expect(answer.json.database).toBe('down');
      const sessionLookups = spy.mock.calls.filter(([text]) => String(text).includes('FROM sessions'));
      expect(sessionLookups).toEqual([]);
    } finally {
      spy.mockRestore();
      errors.mockRestore();
    }
  });

  it('does not run the session lookup on an open route', async () => {
    const spy = vi.spyOn(app.db.pool, 'query');
    await app.get('/sign-in');
    expect(spy.mock.calls.filter(([text]) => String(text).includes('FROM sessions'))).toEqual([]);
    spy.mockRestore();
  });

  it('answers a foreign Origin 403 before anything else, also with a session', async () => {
    const response = await fetch(app.base + '/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://evil.example', cookie: `session=${app.session}` },
      body: JSON.stringify({ customerId: 1 }),
    });
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe('foreign_origin');
  });

  it('answers a body that is too large 413 and a malformed one 400 before the session check, with a session too', async () => {
    const tooLarge = await app.post('/api/orders', { note: 'x'.repeat(110_000) });
    expect(tooLarge.status).toBe(413);
    const malformed = await app.post('/api/orders', '{not json');
    expect(malformed.status).toBe(400);
  });
});

/** A request with a raw method and path, and an optional cookie; redirects are not followed. */
async function rawRequest(app: TestApp, method: string, path: string, cookie?: string): Promise<Answer> {
  const response = await fetch(app.base + path, {
    method,
    headers: cookie === undefined ? {} : { cookie },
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
