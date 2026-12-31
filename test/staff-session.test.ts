import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/accounts/passwords.js';
import { createAccount, createSession } from '../src/accounts/store.js';
import { isOpenRoute, routeList, send, spellings } from './helpers/access.js';
import { startApp, type TestApp } from './helpers/app.js';

// The admin accounts page is admin-only: its GET answers admin 200 and staff 403, and its Accounts link is in the
// admin navigation only. The admin-only API calls are POST /api/accounts, the switch form and PUT of one warehouse.
const ADMIN_PAGE = '/admin/accounts';
const ACCOUNTS_LINK = /\s*<a href="\/admin\/accounts">Accounts<\/a>/;
// The switch form, with the id spelled as a number (the spellings use id 1).
const SWITCH = /^\/admin\/accounts\/\d+\/active$/;
// The warehouse update, with the id spelled as a number.
const WAREHOUSE_UPDATE = /^\/api\/warehouses\/\d+$/;

// This file makes its own admin and staff sessions, so it checks the same thing in the admin run and the staff run.
describe('a staff session answers every route as an admin does (criterion 3)', () => {
  let app: TestApp;
  let admin: string;
  let staff: string;

  beforeAll(async () => {
    app = await startApp({ session: false });
    const adminId = await createAccount(app.db.pool, 'owner@example.com', await hashPassword('owner-secret'), 'admin', null);
    const staffId = await createAccount(app.db.pool, 'desk@example.com', await hashPassword('desk-secret'), 'staff', null);
    admin = await createSession(app.db.pool, adminId);
    staff = await createSession(app.db.pool, staffId);
  });

  afterAll(async () => {
    await app.stop();
  });

  it('answers every GET route, in every spelling, the same for a staff session as for an admin session', async () => {
    const failures: string[] = [];
    for (const route of routeList()) {
      // /api/me carries the account's own email and role, checked on its own below.
      if (route.method !== 'GET' || isOpenRoute(route.method, route.path) || route.path === '/api/me') continue;
      for (const attempt of spellings(route.method, route.path)) {
        if (attempt.method === 'GET' && attempt.path.split('?')[0] === ADMIN_PAGE) continue;
        // An admin-only call answers differently for the two accounts by design; warehouse-update.test.ts checks it.
        if (attempt.method === 'PUT' && WAREHOUSE_UPDATE.test(attempt.path.split('?')[0])) continue;
        const asAdmin = await send(app, attempt.method, attempt.path, admin);
        const asStaff = await send(app, attempt.method, attempt.path, staff);
        const adminText = asAdmin.text.replace(ACCOUNTS_LINK, '');
        if (asAdmin.status !== asStaff.status || adminText !== asStaff.text) {
          failures.push(`${attempt.method} ${attempt.path}: admin ${asAdmin.status}, staff ${asStaff.status}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it('never answers a staff session 401 or 403, on any route, except the admin-only calls', async () => {
    const failures: string[] = [];
    for (const route of routeList()) {
      if (isOpenRoute(route.method, route.path)) continue;
      for (const attempt of spellings(route.method, route.path)) {
        const answer = await send(app, attempt.method, attempt.path, staff, {});
        const plain = attempt.path.split('?')[0];
        const adminOnly =
          (attempt.method === 'POST' && (plain === '/api/accounts' || plain === ADMIN_PAGE || SWITCH.test(plain))) ||
          (attempt.method === 'PUT' && WAREHOUSE_UPDATE.test(plain)) ||
          (attempt.method === 'GET' && plain === ADMIN_PAGE);
        if (answer.status === 401) failures.push(`${attempt.method} ${attempt.path}: 401`);
        if (answer.status === 403 && !adminOnly) failures.push(`${attempt.method} ${attempt.path}: 403`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('answers GET /api/me as staff with its role staff', async () => {
    const me = await send(app, 'GET', '/api/me', staff);
    expect(me.status).toBe(200);
    expect(me.json).toEqual({ email: 'desk@example.com', role: 'staff', customerId: null });
  });

  it('refuses POST /api/accounts to a staff session with 403 not_allowed, and creates no account', async () => {
    const before = (await app.db.pool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n;
    const answer = await send(app, 'POST', '/api/accounts', staff, {
      email: 'new@example.com',
      password: 'secret-pass-123',
      role: 'customer',
      customerId: null,
    });
    expect(answer.status).toBe(403);
    expect(answer.json.error.code).toBe('not_allowed');
    expect((await app.db.pool.query('SELECT count(*)::int AS n FROM accounts')).rows[0].n).toBe(before);
  });

  it('answers an unknown path 404 for a staff session, as for an admin', async () => {
    expect((await send(app, 'GET', '/nope', staff)).status).toBe(404);
    expect((await send(app, 'GET', '/api/nope', staff)).status).toBe(404);
  });
});
